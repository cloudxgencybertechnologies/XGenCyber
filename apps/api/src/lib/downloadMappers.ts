import type { Download, PublicDownloadItem, AllowedDownloadExtension } from '@site/shared';
import type { IDownload } from '../models/Download.js';
import {
  formatFileSize,
  EXTENSION_FILETYPE_MAP,
} from './fileValidation.js';

function extractId(doc: { _id?: unknown; id?: unknown }): string {
  return String(doc.id || doc._id);
}

export function toAdminDownload(doc: IDownload & { _id?: unknown; id?: unknown }): Download {
  return {
    id: extractId(doc),
    slug: doc.slug,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    status: doc.status,
    file: doc.file
      ? {
          storedName: doc.file.storedName,
          originalName: doc.file.originalName,
          ext: doc.file.ext,
          mime: doc.file.mime,
          sizeBytes: doc.file.sizeBytes,
          sha256: doc.file.sha256,
        }
      : undefined,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function toPublicDownload(
  doc: IDownload & { _id?: unknown; id?: unknown },
): PublicDownloadItem {
  const ext = (doc.file?.ext || '.bin') as AllowedDownloadExtension;
  const sizeBytes = doc.file?.sizeBytes || 0;
  const fileType = EXTENSION_FILETYPE_MAP[ext] || ext.replace(/^\./, '').toUpperCase();

  return {
    id: extractId(doc),
    slug: doc.slug,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    fileType,
    sizeBytes,
    formattedSize: formatFileSize(sizeBytes),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

