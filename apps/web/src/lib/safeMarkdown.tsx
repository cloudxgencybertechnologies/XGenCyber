import React from 'react';
import Link from '../components/AppLink';
import {
  parseMarkdown,
  type MarkdownDoc,
  type MarkdownBlockNode,
  type MarkdownInlineNode,
  type ListItemNode,
} from '@site/shared';

export interface SafeMarkdownProps {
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
          className="rounded bg-surface px-1.5 py-0.5 font-mono text-sm text-ink border border-border"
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
            className="text-red hover:underline font-medium focus:outline-none focus:ring-2 focus:ring-red rounded"
          >
            {children}
            <span className="sr-only"> (opens in new tab)</span>
          </a>
        );
      }
      return (
        <Link
          key={idx}
          href={node.href}
          className="text-red hover:underline font-medium focus:outline-none focus:ring-2 focus:ring-red rounded"
        >
          {children}
        </Link>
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
        <p key={idx} className="mb-6 text-base leading-relaxed text-ink/80">
          {block.children.map((c, cIdx) => renderInline(c, cIdx))}
        </p>
      );
    case 'heading': {
      const headingChildren = block.children.map((c, cIdx) => renderInline(c, cIdx));
      if (block.level === 2) {
        return (
          <h2
            key={idx}
            id={block.id}
            className="mt-10 mb-4 font-serif text-2xl font-bold tracking-tight text-ink sm:text-3xl scroll-mt-24"
          >
            {headingChildren}
          </h2>
        );
      }
      if (block.level === 3) {
        return (
          <h3
            key={idx}
            id={block.id}
            className="mt-8 mb-3 font-serif text-xl font-bold tracking-tight text-ink sm:text-2xl scroll-mt-24"
          >
            {headingChildren}
          </h3>
        );
      }
      return (
        <h4
          key={idx}
          id={block.id}
          className="mt-6 mb-2 font-serif text-lg font-bold tracking-tight text-ink sm:text-xl scroll-mt-24"
        >
          {headingChildren}
        </h4>
      );
    }
    case 'code_block':
      return (
        <pre
          key={idx}
          className="my-6 overflow-x-auto rounded-lg border border-border bg-carbon/95 p-4 font-mono text-sm text-silver-soft"
        >
          <code>{block.code}</code>
        </pre>
      );
    case 'thematic_break':
      return <hr key={idx} className="my-8 border-t border-border" />;
    case 'blockquote':
      return (
        <blockquote
          key={idx}
          className="my-6 border-l border-red bg-red/5 py-2 pl-4 italic text-ink/80 rounded-r"
        >
          {block.children.map((c, cIdx) => renderInline(c, cIdx))}
        </blockquote>
      );
    case 'list': {
      const items = block.items.map((it, itIdx) => renderListItem(it, itIdx));
      if (block.ordered) {
        return (
          <ol key={idx} className="my-4 list-decimal pl-6 space-y-2 text-ink/80">
            {items}
          </ol>
        );
      }
      return (
        <ul key={idx} className="my-4 list-disc pl-6 space-y-2 text-ink/80">
          {items}
        </ul>
      );
    }
    default:
      return null;
  }
}

export function SafeMarkdown({ content, doc, className }: SafeMarkdownProps): React.JSX.Element {
  const document = doc || (content ? parseMarkdown(content) : null);

  if (!document || document.children.length === 0) {
    return <div className={className} />;
  }

  return (
    <article className={className}>
      {document.children.map((block, idx) => renderBlock(block, idx))}
    </article>
  );
}
