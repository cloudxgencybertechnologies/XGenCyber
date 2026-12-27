import React from 'react';
import {
  type PublicNewsItem,
  type NewsSeverity,
  NewsCategoryLabels,
  NewsSeverityLabels,
  validateSourceUrl,
} from '@site/shared';

export interface NewsItemCardProps {
  item: PublicNewsItem;
}

const severityClasses: Record<NewsSeverity, string> = {
  critical: 'bg-danger-bg text-danger-text border-danger-bg',
  high: 'bg-danger-bg text-danger-text border-danger-bg',
  medium: 'bg-warn-bg text-warn-text border-warn-bg',
  low: 'bg-info-bg text-info-text border-info-bg',
};

export function NewsItemCard({ item }: NewsItemCardProps): React.JSX.Element {
  const formattedDate = new Date(item.itemDate).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const categoryLabel = NewsCategoryLabels[item.category] || item.category;

  const isSafeUrl = validateSourceUrl(item.sourceUrl).valid;

  const sourceHost = (() => {
    if (!isSafeUrl) return '';
    try {
      return new URL(item.sourceUrl).hostname;
    } catch {
      return '';
    }
  })();

  return (
    <article className="group flex flex-col justify-between rounded-xl border border-border bg-white p-5 sm:p-6 shadow-sm transition hover:border-red hover:shadow-md">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-silver-soft px-2.5 py-0.5 font-medium text-carbon border border-border">
            {categoryLabel}
          </span>

          {item.severity ? (
            <span
              className={`rounded-full px-2.5 py-0.5 font-medium border ${severityClasses[item.severity]}`}
            >
              {NewsSeverityLabels[item.severity] || item.severity}
            </span>
          ) : null}

          <span className="text-slate/60">•</span>
          <time dateTime={new Date(item.itemDate).toISOString()} className="text-slate">
            {formattedDate}
          </time>
        </div>

        <h3 className="mt-3 text-lg sm:text-xl font-bold tracking-tight text-ink group-hover:text-red">
          {isSafeUrl ? (
            <a
              href={item.sourceUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex items-baseline gap-1.5 focus:outline-none focus:ring-2 focus:ring-red rounded"
            >
              <span>{item.title}</span>
              <svg
                className="inline-block h-4 w-4 shrink-0 text-slate/70 group-hover:text-red transition-colors self-center"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                />
              </svg>
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ) : (
            <span>{item.title}</span>
          )}
        </h3>

        <p className="mt-2.5 text-sm leading-relaxed text-slate">
          {item.summary}
        </p>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-border/60 pt-3.5 text-xs text-slate">
        <span className="font-medium">
          Source: <span className="text-ink">{item.sourceName}</span>
          {sourceHost ? <span className="text-slate font-normal"> ({sourceHost})</span> : null}
        </span>

        {isSafeUrl ? (
          <a
            href={item.sourceUrl}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex items-center gap-1 font-medium text-red hover:underline focus:outline-none focus:ring-2 focus:ring-red rounded"
          >
            <span>Read original</span>
            <span aria-hidden="true">&rarr;</span>
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : null}
      </div>
    </article>
  );
}
