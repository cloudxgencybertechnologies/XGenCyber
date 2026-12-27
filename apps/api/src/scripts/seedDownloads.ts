import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Download } from '../models/Download.js';
import { validateFileContent, sanitizeFilename } from '../lib/fileValidation.js';
import { logger } from '../lib/logger.js';
import type { DownloadCategory } from '@site/shared';

export interface CatalogItem {
  slug: string;
  title: string;
  description: string;
  category: DownloadCategory;
  file: string;
}

export const PUBLISHED_SEED_FILES = [
  'incident-response-template.docx',
  'linux-privilege-escalation-checklist.pdf',
  'network-pentesting-lab-setup-guide.pdf',
];

export async function seedDownloads(options?: {
  uploadsDir?: string;
  catalogPath?: string;
  sourceFilesDir?: string;
}): Promise<{ total: number; published: number }> {
  const uploadsDir =
    options?.uploadsDir ||
    path.resolve(process.cwd(), process.env['UPLOADS_DIR'] || './data/uploads');

  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const catalogPath =
    options?.catalogPath ||
    path.resolve(process.cwd(), 'apps/web/src/content/downloads.json');

  const sourceFilesDir =
    options?.sourceFilesDir ||
    path.resolve(process.cwd(), 'apps/web/public/files/downloads');

  let catalog: CatalogItem[] = [];
  if (fs.existsSync(catalogPath)) {
    try {
      const raw = fs.readFileSync(catalogPath, 'utf-8');
      const parsed = JSON.parse(raw);
      catalog = Array.isArray(parsed.items) ? parsed.items : [];
    } catch (err) {
      logger.warn({ err }, 'Failed to parse downloads.json for seeding');
    }
  }

  let publishedCount = 0;
  for (const item of catalog) {
    let doc = await Download.findOne({ slug: item.slug });
    if (!doc) {
      doc = new Download({
        slug: item.slug,
        title: item.title,
        description: item.description,
        category: item.category,
        status: 'draft',
        file: null,
      });
    } else {
      doc.title = item.title;
      doc.description = item.description;
      doc.category = item.category;
    }

    // Check if real file exists to attach & publish
    const sourceFilePath = path.join(sourceFilesDir, item.file);
    const isTargetPublished = PUBLISHED_SEED_FILES.includes(item.file);

    if (isTargetPublished && fs.existsSync(sourceFilePath)) {
      const buffer = fs.readFileSync(sourceFilePath);
      if (buffer.length > 0) {
        const validation = validateFileContent(buffer, item.file);
        if (validation.valid && validation.ext && validation.mime) {
          // If already stored and exists in uploadsDir, keep it; otherwise write new
          let storedName = doc.file?.storedName;
          if (!storedName || !fs.existsSync(path.join(uploadsDir, storedName))) {
            storedName = `${crypto.randomUUID()}${validation.ext}`;
            fs.writeFileSync(path.join(uploadsDir, storedName), buffer);
          }

          doc.file = {
            storedName,
            originalName: sanitizeFilename(item.file, item.slug),
            ext: validation.ext,
            mime: validation.mime,
            sizeBytes: validation.sizeBytes ?? buffer.length,
            sha256: validation.sha256 ?? '',
          };
          doc.status = 'published';
          publishedCount++;
        }
      }
    }

    await doc.save();
  }

  return { total: catalog.length, published: publishedCount };
}
