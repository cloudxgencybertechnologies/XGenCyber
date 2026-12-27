import crypto from 'node:crypto';
import path from 'node:path';
import type { AllowedDownloadExtension } from '@site/shared';

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const EXTENSION_MIME_MAP: Record<AllowedDownloadExtension, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
};

export const EXTENSION_FILETYPE_MAP: Record<AllowedDownloadExtension, string> = {
  '.pdf': 'PDF',
  '.docx': 'DOCX',
  '.zip': 'ZIP',
  '.txt': 'TXT',
  '.md': 'MD',
  '.csv': 'CSV',
};

export interface FileValidationResult {
  valid: boolean;
  error?: string;
  ext?: AllowedDownloadExtension;
  mime?: string;
  fileType?: string;
  sizeBytes?: number;
  sha256?: string;
}

export function sanitizeFilename(originalName: string, fallbackSlug = 'download'): string {
  const base = path.basename(originalName).trim();
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_');
  const truncated = cleaned.slice(0, 100);
  if (!truncated || truncated === '.' || truncated === '..') {
    return `${fallbackSlug}.bin`;
  }
  return truncated;
}

export function formatFileSize(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    const formatted = kb >= 100 || Number.isInteger(kb) ? Math.round(kb) : Number(kb.toFixed(1));
    return `${formatted} KB`;
  }
  const mb = kb / 1024;
  const formatted = mb >= 100 || Number.isInteger(mb) ? Math.round(mb) : Number(mb.toFixed(1));
  return `${formatted} MB`;
}

export function validateFileContent(
  buffer: Buffer,
  filename: string,
): FileValidationResult {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'File is empty (0 bytes).' };
  }

  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size exceeds the 10 MB limit (${formatFileSize(buffer.length)}).`,
    };
  }

  const rawExt = path.extname(filename).toLowerCase();
  const allowedExtensions: AllowedDownloadExtension[] = [
    '.pdf',
    '.txt',
    '.md',
    '.csv',
    '.zip',
    '.docx',
  ];

  if (!allowedExtensions.includes(rawExt as AllowedDownloadExtension)) {
    return {
      valid: false,
      error: `File extension "${rawExt}" is not allowed. Only .pdf, .txt, .md, .csv, .zip, and .docx are permitted.`,
    };
  }

  const ext = rawExt as AllowedDownloadExtension;

  // Global rejection of known dangerous magic bytes regardless of claimed extension
  if (buffer.length >= 2) {
    // Windows PE executable (MZ)
    if (buffer[0] === 0x4d && buffer[1] === 0x5a) {
      return { valid: false, error: 'Executable files are strictly forbidden.' };
    }
  }
  if (buffer.length >= 4) {
    // Linux ELF (\x7fELF)
    if (buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) {
      return { valid: false, error: 'Executable binaries are strictly forbidden.' };
    }
  }
  if (buffer.length >= 2) {
    // Unix shebang (#!)
    if (buffer[0] === 0x23 && buffer[1] === 0x21) {
      return { valid: false, error: 'Executable scripts with shebangs are strictly forbidden.' };
    }
  }

  // Magic bytes / content checks per extension
  if (ext === '.pdf') {
    // PDF must start with %PDF- (0x25, 0x50, 0x44, 0x46, 0x2D)
    if (buffer.length < 5 || buffer.toString('utf-8', 0, 5) !== '%PDF-') {
      return { valid: false, error: 'Invalid PDF file: missing %PDF- header.' };
    }
  } else if (ext === '.zip' || ext === '.docx') {
    // ZIP / DOCX must start with PK (0x50, 0x4B)
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      return { valid: false, error: `Invalid ${ext.toUpperCase()} file: missing PK zip header.` };
    }
  } else if (ext === '.txt' || ext === '.md' || ext === '.csv') {
    // Must be valid UTF-8 text with NO NUL bytes (0x00)
    for (let i = 0; i < buffer.length; i++) {
      if (buffer[i] === 0x00) {
        return {
          valid: false,
          error: `Binary content with NUL bytes detected in text file "${filename}".`,
        };
      }
    }

    // Reject HTML/SVG tags disguised as text
    const textPreview = buffer.slice(0, 1024).toString('utf-8').toLowerCase();
    if (
      textPreview.includes('<!doctype html') ||
      textPreview.includes('<html') ||
      textPreview.includes('<svg') ||
      textPreview.includes('<script')
    ) {
      return {
        valid: false,
        error: 'HTML and SVG content are strictly forbidden.',
      };
    }
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const mime = EXTENSION_MIME_MAP[ext];
  const fileType = EXTENSION_FILETYPE_MAP[ext];

  return {
    valid: true,
    ext,
    mime,
    fileType,
    sizeBytes: buffer.length,
    sha256,
  };
}

