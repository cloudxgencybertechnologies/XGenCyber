import React from 'react';
import { BlogCategories, type BlogCategory } from '@site/shared';

export interface PostMetaFieldsProps {
  title: string;
  onTitleChange: (val: string) => void;
  slug: string;
  onSlugChange: (val: string) => void;
  isPublished: boolean;
  category: BlogCategory;
  onCategoryChange: (cat: BlogCategory) => void;
  authorName: string;
  onAuthorChange: (val: string) => void;
  tagsInput: string;
  onTagsChange: (val: string) => void;
  excerpt: string;
  onExcerptChange: (val: string) => void;
}

export function PostMetaFields({
  title,
  onTitleChange,
  slug,
  onSlugChange,
  isPublished,
  category,
  onCategoryChange,
  authorName,
  onAuthorChange,
  tagsInput,
  onTagsChange,
  excerpt,
  onExcerptChange,
}: PostMetaFieldsProps): React.JSX.Element {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="post-title" className="block text-xs font-semibold text-ink uppercase">
            Title (max 120)
          </label>
          <input
            id="post-title"
            type="text"
            maxLength={120}
            required
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="Article title"
            className="mt-1 block w-full rounded-md border border-border px-3 py-1.5 text-sm text-ink focus:border-blue focus:outline-none focus:ring-1 focus:ring-blue"
          />
        </div>

        <div>
          <label htmlFor="post-slug" className="block text-xs font-semibold text-ink uppercase">
            Slug {isPublished ? '(locked - published)' : '(kebab-case)'}
          </label>
          <input
            id="post-slug"
            type="text"
            maxLength={80}
            required
            disabled={isPublished}
            value={slug}
            onChange={(e) => onSlugChange(e.target.value)}
            placeholder="article-slug"
            className="mt-1 block w-full rounded-md border border-border px-3 py-1.5 text-sm text-ink disabled:bg-cream-dark disabled:text-slate focus:border-blue focus:outline-none focus:ring-1 focus:ring-blue"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="post-cat" className="block text-xs font-semibold text-ink uppercase">
            Category
          </label>
          <select
            id="post-cat"
            value={category}
            onChange={(e) => onCategoryChange(e.target.value as BlogCategory)}
            className="mt-1 block w-full rounded-md border border-border bg-white px-3 py-1.5 text-sm text-ink focus:border-blue focus:outline-none focus:ring-1 focus:ring-blue"
          >
            {BlogCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="post-author" className="block text-xs font-semibold text-ink uppercase">
            Author Name
          </label>
          <input
            id="post-author"
            type="text"
            maxLength={80}
            required
            value={authorName}
            onChange={(e) => onAuthorChange(e.target.value)}
            className="mt-1 block w-full rounded-md border border-border px-3 py-1.5 text-sm text-ink focus:border-blue focus:outline-none focus:ring-1 focus:ring-blue"
          />
        </div>

        <div>
          <label htmlFor="post-tags" className="block text-xs font-semibold text-ink uppercase">
            Tags (max 5, comma-separated)
          </label>
          <input
            id="post-tags"
            type="text"
            value={tagsInput}
            onChange={(e) => onTagsChange(e.target.value)}
            placeholder="ai, security, guide"
            className="mt-1 block w-full rounded-md border border-border px-3 py-1.5 text-sm text-ink focus:border-blue focus:outline-none focus:ring-1 focus:ring-blue"
          />
        </div>
      </div>

      <div>
        <div className="flex justify-between">
          <label htmlFor="post-excerpt" className="block text-xs font-semibold text-ink uppercase">
            Excerpt (max 300)
          </label>
          <span className="text-xs text-slate">{excerpt.length} / 300</span>
        </div>
        <textarea
          id="post-excerpt"
          rows={2}
          maxLength={300}
          required
          value={excerpt}
          onChange={(e) => onExcerptChange(e.target.value)}
          placeholder="Brief summary of the article..."
          className="mt-1 block w-full rounded-md border border-border px-3 py-1.5 text-sm text-ink focus:border-blue focus:outline-none focus:ring-1 focus:ring-blue"
        />
      </div>
    </>
  );
}

