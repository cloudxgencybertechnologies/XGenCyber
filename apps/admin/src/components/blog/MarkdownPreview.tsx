import React from 'react';
import {
  parseMarkdown,
  type MarkdownDoc,
  type MarkdownBlockNode,
  type MarkdownInlineNode,
  type ListItemNode,
} from '@site/shared';

export interface MarkdownPreviewProps {
  content?: string;
  doc?: MarkdownDoc;
  className?: string;
}

function renderInline(node: MarkdownInlineNode, idx: number): React.ReactNode {
  switch (node.type) {
    case 'text':
      return <React.Fragment key={idx}>{node.value}</React.Fragment>;
    case 'inline_code':
      return (
        <code
          key={idx}
          className="rounded bg-cream-dark px-1.5 py-0.5 font-mono text-sm text-ink border border-border"
        >
          {node.value}
        </code>
      );
    case 'strong':
      return (
        <strong key={idx} className="font-semibold text-ink">
          {node.children.map((c, cIdx) => renderInline(c, cIdx))}
        </strong>
      );
    case 'emphasis':
      return (
        <em key={idx} className="italic text-ink">
          {node.children.map((c, cIdx) => renderInline(c, cIdx))}
        </em>
      );
    case 'link': {
      const children = node.children.map((c, cIdx) => renderInline(c, cIdx));
      if (node.isExternal) {
        return (
          <a
            key={idx}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="text-blue hover:underline font-medium focus:outline-none focus:ring-2 focus:ring-blue rounded"
          >
            {children}
            <span className="sr-only"> (opens in new tab)</span>
          </a>
        );
      }
      return (
        <a
          key={idx}
          href={node.href}
          className="text-blue hover:underline font-medium focus:outline-none focus:ring-2 focus:ring-blue rounded"
        >
          {children}
        </a>
      );
    }
    default:
      return null;
  }
}

function renderListItem(item: ListItemNode, idx: number): React.ReactNode {
  return (
    <li key={idx} className="leading-relaxed">
      {item.children.map((c, cIdx) => renderInline(c, cIdx))}
    </li>
  );
}

function renderBlock(block: MarkdownBlockNode, idx: number): React.ReactNode {
  switch (block.type) {
    case 'paragraph':
      return (
        <p key={idx} className="mb-4 text-sm leading-relaxed text-ink/80">
          {block.children.map((c, cIdx) => renderInline(c, cIdx))}
        </p>
      );
    case 'heading': {
      const headingChildren = block.children.map((c, cIdx) => renderInline(c, cIdx));
      if (block.level === 2) {
        return (
          <h2 key={idx} id={block.id} className="mt-6 mb-3 font-serif text-xl font-bold text-ink">
            {headingChildren}
          </h2>
        );
      }
      if (block.level === 3) {
        return (
          <h3 key={idx} id={block.id} className="mt-5 mb-2 font-serif text-lg font-bold text-ink">
            {headingChildren}
          </h3>
        );
      }
      return (
        <h4 key={idx} id={block.id} className="mt-4 mb-2 font-serif text-base font-bold text-ink">
          {headingChildren}
        </h4>
      );
    }
    case 'code_block':
      return (
        <pre
          key={idx}
          className="my-4 overflow-x-auto rounded-lg border border-border bg-navy/95 p-3 font-mono text-xs text-soft-blue"
        >
          <code>{block.code}</code>
        </pre>
      );
    case 'thematic_break':
      return <hr key={idx} className="my-6 border-t border-border" />;
    case 'blockquote':
      return (
        <blockquote
          key={idx}
          className="my-4 border-l-4 border-blue bg-blue/5 py-1.5 pl-3 italic text-ink/80 rounded-r text-sm"
        >
          {block.children.map((c, cIdx) => renderInline(c, cIdx))}
        </blockquote>
      );
    case 'list': {
      const items = block.items.map((it, itIdx) => renderListItem(it, itIdx));
      if (block.ordered) {
        return (
          <ol key={idx} className="my-3 list-decimal pl-6 space-y-1 text-sm text-ink/80">
            {items}
          </ol>
        );
      }
      return (
        <ul key={idx} className="my-3 list-disc pl-6 space-y-1 text-sm text-ink/80">
          {items}
        </ul>
      );
    }
    default:
      return null;
  }
}

export function MarkdownPreview({ content, doc, className }: MarkdownPreviewProps): React.JSX.Element {
  const document = doc || (content ? parseMarkdown(content) : null);

  if (!document || document.children.length === 0) {
    return (
      <div className={`p-4 text-sm text-slate italic ${className || ''}`}>
        No content to preview.
      </div>
    );
  }

  return (
    <article className={`rounded-lg border border-border bg-white p-4 ${className || ''}`}>
      {document.children.map((block, idx) => renderBlock(block, idx))}
    </article>
  );
}
