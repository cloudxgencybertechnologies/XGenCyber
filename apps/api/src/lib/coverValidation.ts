import crypto from 'node:crypto';
import path from 'node:path';
import type { AllowedCoverExtension } from '@site/shared';
import { processJpeg, processPng, processWebp } from './galleryImage.js';

export const MAX_COVER_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

export const COVER_MIME_MAP: Record<AllowedCoverExtension, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

export interface CoverValidationResult {
  valid: boolean;
  error?: string;
  ext?: AllowedCoverExtension;
  mime?: string;
  sizeBytes?: number;
  sha256?: string;
  sanitizedBuffer?: Buffer;
}

export function validateCoverImageContent(
  buffer: Buffer,
  filename: string,
): CoverValidationResult {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'Cover image is empty (0 bytes).' };
  }

  if (buffer.length > MAX_COVER_SIZE_BYTES) {
    return { valid: false, error: 'Cover image exceeds 2 MB limit.' };
  }

  const rawExt = path.extname(filename).toLowerCase();
  const allowedExtensions: AllowedCoverExtension[] = ['.png', '.jpg', '.jpeg', '.webp'];
  if (!allowedExtensions.includes(rawExt as AllowedCoverExtension)) {
    return {
      valid: false,
      error: `File extension "${rawExt}" is not allowed. Only PNG, JPG, JPEG, and WebP are supported.`,
    };
  }

  // 1. Explicitly reject GIF
  if (
    buffer.length >= 6 &&
    (buffer.toString('utf-8', 0, 6) === 'GIF87a' || buffer.toString('utf-8', 0, 6) === 'GIF89a')
  ) {
    return { valid: false, error: 'GIF format is not supported; use PNG, JPG, or WebP.' };
  }

  const ext = rawExt as AllowedCoverExtension;

  // 2. Verify magic bytes first
  let parseResult: { stripped: Buffer; width: number; height: number };
  try {
    if (ext === '.png') {
      const isPng =
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a;
      if (!isPng) {
        return { valid: false, error: 'This file is not a valid PNG image.' };
      }
      parseResult = processPng(buffer);
    } else if (ext === '.jpg' || ext === '.jpeg') {
      const isJpg =
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff;
      if (!isJpg) {
        return { valid: false, error: 'This file is not a valid JPG image.' };
      }
      parseResult = processJpeg(buffer);
    } else {
      const isWebp =
        buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP';
      if (!isWebp) {
        return { valid: false, error: 'This file is not a valid WebP image.' };
      }
      parseResult = processWebp(buffer);
    }
  } catch {
    return { valid: false, error: 'Corrupt or truncated image file.' };
  }

  const { stripped } = parseResult;

  // 3. Scan only stripped header region (<= 64 bytes), never compressed pixel data
  const headerPreview = stripped.subarray(0, 64).toString('utf-8').toLowerCase();
  if (
    headerPreview.includes('<svg') ||
    headerPreview.includes('<html') ||
    headerPreview.includes('<!doctype') ||
    headerPreview.includes('<script')
  ) {
    return { valid: false, error: 'SVG and HTML image files are strictly forbidden.' };
  }

  const sha256 = crypto.createHash('sha256').update(stripped).digest('hex');
  const mime = COVER_MIME_MAP[ext];

  return {
    valid: true,
    ext,
    mime,
    sizeBytes: stripped.length,
    sha256,
    sanitizedBuffer: stripped,
  };
}
