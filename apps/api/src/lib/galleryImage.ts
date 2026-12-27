import crypto from 'node:crypto';
import path from 'node:path';
import type { AllowedGalleryExtension } from '@site/shared';
import { GalleryImageMimeMap } from '@site/shared';

export const MAX_GALLERY_IMAGE_SIZE = 2 * 1024 * 1024; // 2 MB

export class GalleryImageError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'GalleryImageError';
    this.status = status;
    this.code = 'VALIDATION_ERROR';
  }
}

export interface ProcessedGalleryImage {
  strippedBuffer: Buffer;
  width: number;
  height: number;
  ext: AllowedGalleryExtension;
  mime: string;
  sizeBytes: number;
  sha256: string;
}

function parseJpegExifOrientation(buf: Buffer): number | undefined {
  if (buf.length < 14 || buf.toString('latin1', 0, 6) !== 'Exif\0\0') return undefined;
  const tiff = buf.subarray(6);
  if (tiff.length < 8) return undefined;
  const isLe = tiff[0] === 0x49 && tiff[1] === 0x49;
  if (!isLe && !(tiff[0] === 0x4d && tiff[1] === 0x4d)) return undefined;
  const r16 = (o: number) => (isLe ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
  const r32 = (o: number) => (isLe ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
  if (r16(2) !== 42) return undefined;
  const ifd0 = r32(4);
  if (ifd0 + 2 > tiff.length) return undefined;
  const count = r16(ifd0);
  for (let i = 0; i < count; i++) {
    const o = ifd0 + 2 + i * 12;
    if (o + 12 > tiff.length) break;
    if (r16(o) === 0x0112) return r16(o + 8);
  }
  return undefined;
}

function buildMinimalJpegApp1(orientation: number): Buffer {
  const b = Buffer.alloc(36);
  b[0] = 0xff; b[1] = 0xe1;
  b.writeUInt16BE(34, 2);
  b.write('Exif\0\0', 4);
  b[10] = 0x49; b[11] = 0x49;
  b.writeUInt16LE(42, 12);
  b.writeUInt32LE(8, 14);
  b.writeUInt16LE(1, 18);
  b.writeUInt16LE(0x0112, 20);
  b.writeUInt16LE(3, 22);
  b.writeUInt32LE(1, 24);
  b.writeUInt16LE(orientation, 28);
  return b;
}

function isSofMarker(m: number): boolean {
  return m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
}

export function processJpeg(buffer: Buffer): { stripped: Buffer; width: number; height: number } {
  let offset = 2;
  let orientation: number | undefined;
  let rawWidth = 0;
  let rawHeight = 0;
  const kept: Buffer[] = [buffer.subarray(0, 2)];

  while (offset < buffer.length) {
    if (offset + 1 >= buffer.length || buffer[offset] !== 0xff) {
      throw new GalleryImageError('Corrupt JPEG: missing marker prefix.', 400);
    }
    const marker = buffer[offset + 1]!;
    offset += 2;
    if (marker === 0xd9) {
      kept.push(Buffer.from([0xff, 0xd9]));
      break;
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > buffer.length) throw new GalleryImageError('Corrupt JPEG segment.', 400);
    const segLen = buffer.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buffer.length) {
      throw new GalleryImageError('Corrupt JPEG segment length.', 400);
    }
    const segData = buffer.subarray(offset + 2, offset + segLen);

    if (isSofMarker(marker)) {
      if (segData.length < 5) throw new GalleryImageError('Corrupt JPEG SOF header.', 400);
      rawHeight = segData.readUInt16BE(1);
      rawWidth = segData.readUInt16BE(3);
    }

    if (marker === 0xe1) {
      const detected = parseJpegExifOrientation(segData);
      if (detected !== undefined && detected >= 1 && detected <= 8) orientation = detected;
    } else if (marker === 0xed || marker === 0xfe) {
      // drop APP13 (Photoshop/IPTC) & COM
    } else if (marker === 0xda) {
      kept.push(buffer.subarray(offset - 2));
      break;
    } else {
      kept.push(buffer.subarray(offset - 2, offset + segLen));
    }
    offset += segLen;
  }

  if (rawWidth === 0 || rawHeight === 0) {
    throw new GalleryImageError('Corrupt JPEG: missing SOF dimensions.', 400);
  }
  if (orientation && orientation >= 2 && orientation <= 8) {
    kept.splice(1, 0, buildMinimalJpegApp1(orientation));
  }
  const swap = Boolean(orientation && orientation >= 5 && orientation <= 8);
  return {
    stripped: Buffer.concat(kept),
    width: swap ? rawHeight : rawWidth,
    height: swap ? rawWidth : rawHeight,
  };
}

export function processPng(buffer: Buffer): { stripped: Buffer; width: number; height: number } {
  const dropped = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);
  let offset = 8;
  let rawWidth = 0;
  let rawHeight = 0;
  const chunks: Buffer[] = [buffer.subarray(0, 8)];

  while (offset < buffer.length) {
    if (offset + 8 > buffer.length) throw new GalleryImageError('Corrupt PNG chunk header.', 400);
    const chunkLen = buffer.readUInt32BE(offset);
    const chunkType = buffer.toString('ascii', offset + 4, offset + 8);
    const total = 12 + chunkLen;
    if (offset + total > buffer.length) throw new GalleryImageError('Corrupt PNG chunk size.', 400);

    if (chunkType === 'IHDR') {
      if (chunkLen < 8) throw new GalleryImageError('Corrupt PNG IHDR chunk.', 400);
      rawWidth = buffer.readUInt32BE(offset + 8);
      rawHeight = buffer.readUInt32BE(offset + 12);
    }
    if (!dropped.has(chunkType)) {
      chunks.push(buffer.subarray(offset, offset + total));
    }
    offset += total;
    if (chunkType === 'IEND') break;
  }

  if (rawWidth === 0 || rawHeight === 0) throw new GalleryImageError('Corrupt PNG dimensions.', 400);
  return { stripped: Buffer.concat(chunks), width: rawWidth, height: rawHeight };
}

export function processWebp(buffer: Buffer): { stripped: Buffer; width: number; height: number } {
  let offset = 12;
  let rawWidth = 0;
  let rawHeight = 0;
  const chunks: Buffer[] = [];

  while (offset < buffer.length) {
    if (offset + 8 > buffer.length) break;
    const fourCC = buffer.toString('ascii', offset, offset + 4);
    const chunkLen = buffer.readUInt32LE(offset + 4);
    const padded = chunkLen + (chunkLen % 2);
    const chunkEnd = offset + 8 + padded;
    if (chunkEnd > buffer.length) throw new GalleryImageError('Corrupt WebP chunk size.', 400);

    const data = buffer.subarray(offset + 8, offset + 8 + chunkLen);

    if (fourCC === 'VP8X' && data.length >= 10) {
      rawWidth = 1 + data.readUIntLE(4, 3);
      rawHeight = 1 + data.readUIntLE(7, 3);
    } else if (rawWidth === 0 && fourCC === 'VP8 ' && data.length >= 10) {
      if (data.readUInt8(3) === 0x9d && data.readUInt8(4) === 0x01 && data.readUInt8(5) === 0x2a) {
        rawWidth = data.readUInt16LE(6) & 0x3fff;
        rawHeight = data.readUInt16LE(8) & 0x3fff;
      }
    } else if (rawWidth === 0 && fourCC === 'VP8L' && data.length >= 5 && data.readUInt8(0) === 0x2f) {
      const b0 = data.readUInt8(1), b1 = data.readUInt8(2), b2 = data.readUInt8(3), b3 = data.readUInt8(4);
      rawWidth = 1 + (((b1 & 0x3f) << 8) | b0);
      rawHeight = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    }

    if (fourCC === 'EXIF' || fourCC === 'XMP ') {
      // drop metadata chunks
    } else if (fourCC === 'VP8X') {
      const cloned = Buffer.from(buffer.subarray(offset, chunkEnd));
      cloned[8] = (cloned[8] ?? 0) & ~0x0c; // clear bit 3 (EXIF) and bit 2 (XMP)
      chunks.push(cloned);
    } else {
      chunks.push(buffer.subarray(offset, chunkEnd));
    }
    offset = chunkEnd;
  }

  if (rawWidth === 0 || rawHeight === 0) throw new GalleryImageError('Corrupt WebP dimensions.', 400);
  const payload = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0);
  header.writeUInt32LE(payload.length + 4, 4);
  header.write('WEBP', 8);

  return { stripped: Buffer.concat([header, payload]), width: rawWidth, height: rawHeight };
}

export function processGalleryImage(buffer: Buffer, originalFilename: string): ProcessedGalleryImage {
  if (!buffer || buffer.length === 0) {
    throw new GalleryImageError('Image file is empty (0 bytes).', 400);
  }
  if (buffer.length > MAX_GALLERY_IMAGE_SIZE) {
    throw new GalleryImageError('Image file exceeds the 2 MB limit.', 400);
  }

  const rawExt = path.extname(originalFilename).toLowerCase();
  const allowed = ['.png', '.jpg', '.jpeg', '.webp'] as const;
  if (!allowed.includes(rawExt as AllowedGalleryExtension)) {
    throw new GalleryImageError(`Extension "${rawExt}" is not allowed. Only PNG, JPG, and WebP are supported.`, 400);
  }
  const ext = rawExt as AllowedGalleryExtension;

  // Reject GIF files early
  if (
    buffer.length >= 6 &&
    (buffer.toString('ascii', 0, 6) === 'GIF87a' || buffer.toString('ascii', 0, 6) === 'GIF89a')
  ) {
    throw new GalleryImageError('GIF format is not supported; use PNG, JPG, or WebP.', 400);
  }

  // (a) Verify magic bytes first before running metadata stripper
  let parseResult: { stripped: Buffer; width: number; height: number };
  try {
    if (ext === '.png') {
      const isPng = buffer.length >= 8 &&
        buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
        buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a;
      if (!isPng) throw new GalleryImageError('This file is not a valid PNG image.', 400);
      parseResult = processPng(buffer);
    } else if (ext === '.jpg' || ext === '.jpeg') {
      if (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
        throw new GalleryImageError('This file is not a valid JPG image.', 400);
      }
      parseResult = processJpeg(buffer);
    } else {
      if (
        buffer.length < 12 ||
        buffer.toString('ascii', 0, 4) !== 'RIFF' ||
        buffer.toString('ascii', 8, 12) !== 'WEBP'
      ) {
        throw new GalleryImageError('This file is not a valid WebP image.', 400);
      }
      parseResult = processWebp(buffer);
    }
  } catch (err) {
    if (err instanceof GalleryImageError) throw err;
    throw new GalleryImageError('Corrupt or truncated image file.', 400);
  }

  const { stripped, width, height } = parseResult;

  // (c) Scan only stripped output header region (first 64 bytes), never compressed pixel data
  const headerPreview = stripped.subarray(0, 64).toString('utf-8').toLowerCase();
  if (
    headerPreview.includes('<svg') ||
    headerPreview.includes('<html') ||
    headerPreview.includes('<!doctype') ||
    headerPreview.includes('<script')
  ) {
    throw new GalleryImageError('SVG and HTML image files are strictly forbidden.', 400);
  }
  if (width <= 0 || height <= 0) throw new GalleryImageError('Invalid image dimensions.', 400);
  if (Math.max(width, height) < 200) {
    throw new GalleryImageError('Image is too small; longest side must be at least 200px.', 400);
  }
  if (width > 8000 || height > 8000) {
    throw new GalleryImageError('Image dimensions exceed maximum allowed side length of 8000px.', 400);
  }
  if (width * height > 40_000_000) {
    throw new GalleryImageError('Image exceeds maximum limit of 40 megapixels.', 400);
  }

  const sha256 = crypto.createHash('sha256').update(stripped).digest('hex');
  return {
    strippedBuffer: stripped,
    width,
    height,
    ext,
    mime: GalleryImageMimeMap[ext],
    sizeBytes: stripped.length,
    sha256,
  };
}
