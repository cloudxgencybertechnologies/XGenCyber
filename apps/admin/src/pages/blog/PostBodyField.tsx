import React, { useState } from 'react';
import { MarkdownPreview } from '../../components/blog/MarkdownPreview.js';

export interface PostBodyFieldProps {
  value: string;
  onChange: (val: string) => void;
}

export function PostBodyField({ value, onChange }: PostBodyFieldProps): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit');

  return (
    <div>
      <div className="flex items-center justify-between border-b border-border pb-1">
        <div className="flex gap-2" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'edit'}
            onClick={() => setActiveTab('edit')}
            className={`px-3 py-1 text-xs font-medium rounded-t ${
              activeTab === 'edit'
                ? 'bg-blue text-white'
                : 'bg-cream-dark text-ink/70 hover:bg-cream-dark/80'
            }`}
          >
            Write Markdown
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'preview'}
            onClick={() => setActiveTab('preview')}
            className={`px-3 py-1 text-xs font-medium rounded-t ${
              activeTab === 'preview'
                ? 'bg-blue text-white'
                : 'bg-cream-dark text-ink/70 hover:bg-cream-dark/80'
            }`}
          >
            Preview
          </button>
        </div>
        <span className="text-xs text-slate">{value.length} / 60,000 chars</span>
      </div>

      {activeTab === 'edit' ? (
        <div className="mt-2">
          <textarea
            id="post-body"
            rows={10}
            maxLength={60000}
            required
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="## Section Title&#10;&#10;Write article body using standard Markdown (headings, bold, lists, code)..."
            className="block w-full font-mono rounded-md border border-border p-3 text-sm text-ink focus:border-blue focus:outline-none focus:ring-1 focus:ring-blue"
          />
          <p className="mt-1 text-xs text-slate">
            Markdown support: ## Heading (h2), ### Subheading (h3), **bold**, *italic*, `code`, ```code blocks```, &gt; quotes, lists, [links](url). Raw HTML and embedded images are stripped.
          </p>
        </div>
      ) : (
        <div className="mt-2 min-h-[220px]">
          <MarkdownPreview content={value} />
        </div>
      )}
    </div>
  );
}

