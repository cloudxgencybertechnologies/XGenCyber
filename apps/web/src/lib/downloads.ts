import path from 'node:path';
import rawDownloadsData from '../content/downloads.json';
import type { DownloadIconKey } from './downloadIcons';

function getFs(): typeof import('node:fs') | null {
  if (typeof window !== 'undefined') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('node:fs');
  } catch {
    return null;
  }
}

export type DownloadCategory =
  | 'cheat-sheet'
  | 'guide'
  | 'checklist'
  | 'wordlist'
  | 'script'
  | 'template'
  | 'tool';

export type DownloadFileType = 'PDF' | 'TXT' | 'MD' | 'CSV' | 'ZIP' | 'DOCX';

export const ALLOWED_CATEGORIES: readonly DownloadCategory[] = [
  'cheat-sheet',
  'guide',
  'checklist',
  'wordlist',
  'script',
  'template',
  'tool',
] as const;

export const EXTENSION_MAP: Record<string, DownloadFileType> = {
  '.pdf': 'PDF',
  '.txt': 'TXT',
  '.md': 'MD',
  '.csv': 'CSV',
  '.zip': 'ZIP',
  '.docx': 'DOCX',
};

export interface DownloadItem {
  slug: string;
  title: string;
  description: string;
  category: DownloadCategory;
  icon: DownloadIconKey;
  file: string;
  fileType: DownloadFileType;
  sizeBytes: number;
  formattedSize: string;
  available: boolean;
}

export function formatFileSize(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024;
    const formatted = kb >= 100 || Number.isInteger(kb) ? Math.round(kb) : Number(kb.toFixed(1));
    return `${formatted} KB`;
  }
  const mb = bytes / (1024 * 1024);
  const formatted = mb >= 100 || Number.isInteger(mb) ? Math.round(mb) : Number(mb.toFixed(1));
  return `${formatted} MB`;
}

export function getDefaultDownloadsDir(): string {
  const cwd = process.cwd();
  const direct = path.resolve(cwd, 'public/files/downloads');
  const fs = getFs();
  return fs?.existsSync(direct) ? direct : path.resolve(cwd, 'apps/web/public/files/downloads');
}

export function loadDownloads(baseDir: string = getDefaultDownloadsDir(), customData?: unknown): DownloadItem[] {
  const data = (customData || rawDownloadsData) as { items: Array<Record<string, unknown>> };
  const rawList = Array.isArray(data?.items) ? data.items : [];
  const seenSlugs = new Set<string>();

  return rawList.map((item, index) => {
    // 1. Forbidden download count fields
    if ('downloads' in item || 'count' in item || 'downloadCount' in item) {
      throw new Error(`Download item at index ${index} contains forbidden download count field.`);
    }

    const slug = typeof item.slug === 'string' ? item.slug.trim() : '';
    if (!slug || seenSlugs.has(slug)) {
      throw new Error(`Invalid or duplicate slug "${slug}" at index ${index}.`);
    }
    seenSlugs.add(slug);

    const title = typeof item.title === 'string' ? item.title.trim() : '';
    const description = typeof item.description === 'string' ? item.description.trim() : '';
    if (!title || !description) {
      throw new Error(`Title and description required for download item "${slug}".`);
    }
    if (description.length > 300) {
      throw new Error(`Description for "${slug}" exceeds 300 characters limit.`);
    }
    if (/\[.*?\]/.test(title) || /\[.*?\]/.test(description)) {
      throw new Error(`Bracket placeholders forbidden in title/description for "${slug}".`);
    }

    const category = item.category as DownloadCategory;
    if (!ALLOWED_CATEGORIES.includes(category)) {
      throw new Error(`Unknown download category "${item.category}" for "${slug}".`);
    }

    const file = typeof item.file === 'string' ? item.file.trim() : '';
    if (!file || file.includes('/') || file.includes('\\') || file.includes('..') || file.startsWith('.')) {
      throw new Error(`Path traversal or invalid file basename "${file}" for "${slug}".`);
    }

    const ext = path.extname(file).toLowerCase();
    const fileType = EXTENSION_MAP[ext];
    if (!fileType) {
      throw new Error(`File extension "${ext}" for "${slug}" not in allowed download extensions.`);
    }

    const filePath = path.join(baseDir, file);
    let sizeBytes = 0;
    let available = false;

    try {
      const fs = getFs();
      if (fs && fs.existsSync(filePath)) {
        const stats = fs.statSync(filePath);
        if (stats.isFile() && stats.size > 0) {
          sizeBytes = stats.size;
          available = true;
        }
      }
    } catch {
      available = false;
      sizeBytes = 0;
    }

    return {
      slug,
      title,
      description,
      category,
      icon: (item.icon as DownloadIconKey) || 'document',
      file,
      fileType,
      sizeBytes,
      formattedSize: formatFileSize(sizeBytes),
      available,
    };
  });
}

export function getAvailableDownloads(
  baseDir: string = getDefaultDownloadsDir(),
  customData?: unknown,
): DownloadItem[] {
  return loadDownloads(baseDir, customData).filter((item) => item.available);
}
