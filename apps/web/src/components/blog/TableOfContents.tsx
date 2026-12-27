import React from 'react';
import type { TocItem } from '@site/shared';

export interface TableOfContentsProps {
  toc?: TocItem[];
}

export function TableOfContents({ toc }: TableOfContentsProps): React.JSX.Element | null {
  if (!toc || toc.length === 0) return null;

  // Render Table of Contents only when there are 3 or more h2 headings
  const h2Count = toc.filter((item) => item.level === 2).length;
  if (h2Count < 3) return null;

  return (
    <nav
      aria-label="Table of contents"
      className="my-8 rounded-xl border border-border bg-white p-6"
    >
      <h2 className="mb-4 font-serif text-lg font-bold text-ink">Table of Contents</h2>
      <ul className="space-y-2 text-sm">
        {toc.map((item) => {
          const indentClass =
            item.level === 3 ? 'pl-4 text-xs' : item.level === 4 ? 'pl-8 text-xs' : 'font-medium';

          return (
            <li key={item.id} className={indentClass}>
              <a
                href={`#${item.id}`}
                className="text-ink/80 hover:text-red hover:underline focus:outline-none focus:ring-2 focus:ring-red rounded transition-colors"
              >
                {item.text}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
