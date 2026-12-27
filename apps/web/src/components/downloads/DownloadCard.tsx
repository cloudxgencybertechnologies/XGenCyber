import React from 'react';
import type { PublicDownloadItem } from '@site/shared';
import { getDownloadIcon, getCategoryDefaultIcon } from '../../lib/downloadIcons';
import { Badge } from '../ui/Badge';

export interface DownloadCardProps {
  item: PublicDownloadItem & { icon?: string; file?: string };
}

export function formatCategoryLabel(category: string): string {
  switch (category) {
    case 'cheat-sheet':
      return 'Cheat Sheet';
    case 'checklist':
      return 'Checklist';
    case 'guide':
      return 'Guide';
    case 'wordlist':
      return 'Wordlist';
    case 'script':
    case 'scripts':
      return 'Script';
    case 'template':
      return 'Template';
    case 'tool':
      return 'Tool';
    default:
      return category;
  }
}

export function DownloadCard({ item }: DownloadCardProps) {
  const Icon = item.icon ? getDownloadIcon(item.icon) : getCategoryDefaultIcon(item.category);

  return (
    <article className="rounded-xl border border-border bg-white p-6 shadow-xs flex flex-col justify-between hover:border-slate/40 transition-colors">
      <div>
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="w-12 h-12 rounded-full bg-silver-soft/40 text-red flex items-center justify-center shrink-0">
            <Icon className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="flex flex-wrap items-center gap-2 justify-end">
            <Badge variant="info">{formatCategoryLabel(item.category)}</Badge>
            <Badge variant="silver-soft">{item.fileType}</Badge>
          </div>
        </div>

        <h2 className="font-heading text-xl font-bold text-ink mb-2">
          {item.title}
        </h2>
        <p className="text-slate text-sm leading-relaxed mb-6">
          {item.description}
        </p>
      </div>

      <div className="flex items-center justify-between pt-4 border-t border-border mt-auto">
        <span className="font-mono text-xs text-slate font-medium">
          {item.formattedSize}
        </span>
        <a
          href={`/api/v1/public/downloads/${item.slug}/file`}
          download
          className="inline-flex items-center justify-center font-medium font-sans text-sm rounded-btn px-4 py-2 min-h-[44px] min-w-[44px] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-red focus-visible:outline-offset-2 select-none bg-red text-white hover:bg-red-hover active:bg-red-hover"
        >
          Download
        </a>
      </div>
    </article>
  );
}
