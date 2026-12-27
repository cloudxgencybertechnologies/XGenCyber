import type {
  MarkdownDoc,
  MarkdownBlockNode,
  MarkdownInlineNode,
  ListItemNode,
  TocItem,
} from './ast.js';

const MAX_LINES = 10000;
const MAX_LINE_LENGTH = 10000;

export function sanitizeUrl(rawUrl: string): { href: string; isExternal: boolean } | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const cleaned = rawUrl.replace(/[\x00-\x20\x7f-\x9f\s]/g, '').trim();
  let decoded = cleaned;
  try {
    decoded = decodeURIComponent(cleaned);
  } catch {
    // Keep cleaned as-is if invalid percent-encoding
  }
  // eslint-disable-next-line no-control-regex
  decoded = decoded.replace(/[\x00-\x20\x7f-\x9f\s]/g, '').toLowerCase();

  if (
    decoded.startsWith('javascript:') ||
    decoded.startsWith('data:') ||
    decoded.startsWith('vbscript:') ||
    decoded.includes('javascript:') ||
    decoded.includes('vbscript:') ||
    decoded.includes('data:text')
  ) {
    return null;
  }

  if (cleaned.startsWith('https://')) return { href: cleaned, isExternal: true };
  if (cleaned.startsWith('mailto:')) return { href: cleaned, isExternal: false };
  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) return { href: cleaned, isExternal: false };

  return null;
}

export function slugifyHeading(text: string): string {
  return text.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-') || 'section';
}

function parseInlines(text: string): MarkdownInlineNode[] {
  const nodes: MarkdownInlineNode[] = [];
  let i = 0;
  const len = Math.min(text.length, MAX_LINE_LENGTH);

  while (i < len) {
    const char = text[i];
    if (!char) break;

    // 1. Raw script/style tags and their contents: strip completely
    const lower = text.slice(i).toLowerCase();
    if (lower.startsWith('<script') && lower.includes('</script>')) {
      i += lower.indexOf('</script>') + 9;
      continue;
    }
    if (lower.startsWith('<style') && lower.includes('</style>')) {
      i += lower.indexOf('</style>') + 8;
      continue;
    }

    // 2. Raw HTML tags: strip them completely
    if (char === '<') {
      const closeIdx = text.indexOf('>', i);
      if (closeIdx !== -1 && /^<[/a-zA-Z][^>]*>$/.test(text.slice(i, closeIdx + 1))) {
        i = closeIdx + 1;
        continue;
      }
    }

    // 2. Inline code: `code`
    if (char === '`') {
      const closeIdx = text.indexOf('`', i + 1);
      if (closeIdx !== -1) {
        nodes.push({ type: 'inline_code', value: text.slice(i + 1, closeIdx) });
        i = closeIdx + 1;
        continue;
      }
    }

    // 3. Bold: **text** or __text__
    if ((text.startsWith('**', i) || text.startsWith('__', i)) && i + 2 < len) {
      const delim = text.slice(i, i + 2);
      const closeIdx = text.indexOf(delim, i + 2);
      if (closeIdx !== -1) {
        nodes.push({ type: 'strong', children: parseInlines(text.slice(i + 2, closeIdx)) });
        i = closeIdx + 2;
        continue;
      }
    }

    // 4. Italic: *text* or _text_
    if ((char === '*' || char === '_') && i + 1 < len) {
      const delim = char;
      const closeIdx = text.indexOf(delim, i + 1);
      if (closeIdx !== -1 && closeIdx > i + 1) {
        nodes.push({ type: 'emphasis', children: parseInlines(text.slice(i + 1, closeIdx)) });
        i = closeIdx + 1;
        continue;
      }
    }

    // 5. Link: [label](url)
    if (char === '[') {
      const closeBracket = text.indexOf(']', i + 1);
      if (closeBracket !== -1 && text[closeBracket + 1] === '(') {
        const closeParen = text.indexOf(')', closeBracket + 2);
        if (closeParen !== -1) {
          const label = text.slice(i + 1, closeBracket);
          const rawUrl = text.slice(closeBracket + 2, closeParen);
          const sanitized = sanitizeUrl(rawUrl);
          if (sanitized) {
            nodes.push({
              type: 'link',
              href: sanitized.href,
              isExternal: sanitized.isExternal,
              children: parseInlines(label),
            });
          } else {
            nodes.push({ type: 'text', value: label });
          }
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Regular text accumulation starting from i up to next special delimiter
    let nextSpecial = len;
    for (const specialChar of ['<', '`', '*', '_', '[']) {
      const idx = text.indexOf(specialChar, i + 1);
      if (idx !== -1 && idx < nextSpecial) {
        nextSpecial = idx;
      }
    }

    const plainText = text.slice(i, nextSpecial);
    if (plainText) {
      nodes.push({ type: 'text', value: plainText });
    }
    i = nextSpecial;
  }

  // Merge consecutive text nodes
  const merged: MarkdownInlineNode[] = [];
  for (const node of nodes) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === 'text' && node.type === 'text') {
      prev.value += node.value;
    } else {
      merged.push(node);
    }
  }
  return merged;
}

function extractTextFromInlines(nodes: MarkdownInlineNode[]): string {
  let res = '';
  for (const node of nodes) {
    if (node.type === 'text' || node.type === 'inline_code') {
      res += node.value;
    } else if ('children' in node) {
      res += extractTextFromInlines(node.children);
    }
  }
  return res;
}

export function parseMarkdown(raw: string): MarkdownDoc {
  if (!raw || typeof raw !== 'string') {
    return { type: 'doc', children: [], toc: [], readingMinutes: 1 };
  }

  const words = raw.trim().split(/\s+/).filter(Boolean).length;
  const readingMinutes = Math.max(1, Math.ceil(words / 200));
  const allLines = raw.split(/\r?\n/).slice(0, MAX_LINES);
  const blocks: MarkdownBlockNode[] = [];
  const toc: TocItem[] = [];
  const seenHeadingIds = new Map<string, number>();

  let lineIdx = 0;
  while (lineIdx < allLines.length) {
    const line = allLines[lineIdx];
    if (line === undefined) break;
    const trimmed = line.trim();

    if (!trimmed) {
      lineIdx++;
      continue;
    }

    // 1. Fenced Code Block: ```lang
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim() || undefined;
      const codeLines: string[] = [];
      lineIdx++;
      while (lineIdx < allLines.length) {
        const cl = allLines[lineIdx];
        if (cl === undefined || cl.trim().startsWith('```')) break;
        codeLines.push(cl);
        lineIdx++;
      }
      if (lineIdx < allLines.length && allLines[lineIdx]?.trim().startsWith('```')) {
        lineIdx++;
      }
      blocks.push({ type: 'code_block', language, code: codeLines.join('\n') });
      continue;
    }

    // 2. Thematic Break: --- or ***
    if (/^(?:---|\*\*\*|___)\s*$/.test(trimmed)) {
      blocks.push({ type: 'thematic_break' });
      lineIdx++;
      continue;
    }

    // 3. Headings: #, ##, ###, #### (treat # and ## as h2)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch && headingMatch[1] && headingMatch[2]) {
      const hashes = headingMatch[1].length;
      const level: 2 | 3 | 4 = hashes <= 2 ? 2 : (hashes as 3 | 4);
      const inlines = parseInlines(headingMatch[2].trim());
      const plain = extractTextFromInlines(inlines);
      const baseId = slugifyHeading(plain);

      const count = seenHeadingIds.get(baseId) || 0;
      seenHeadingIds.set(baseId, count + 1);
      const id = count === 0 ? baseId : `${baseId}-${count}`;

      blocks.push({ type: 'heading', level, id, children: inlines });
      toc.push({ id, text: plain, level });
      lineIdx++;
      continue;
    }

    // 4. Blockquotes: > quote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (lineIdx < allLines.length) {
        const ql = allLines[lineIdx];
        if (ql === undefined || !ql.trim().startsWith('>')) break;
        quoteLines.push(ql.trim().replace(/^>\s?/, ''));
        lineIdx++;
      }
      blocks.push({ type: 'blockquote', children: parseInlines(quoteLines.join(' ')) });
      continue;
    }

    // 5. Lists (Ordered or Unordered)
    const isUnordered = /^[-*]\s+/.test(trimmed);
    const isOrdered = /^\d+\.\s+/.test(trimmed);
    if (isUnordered || isOrdered) {
      const ordered = isOrdered;
      const items: ListItemNode[] = [];
      while (lineIdx < allLines.length) {
        const curr = allLines[lineIdx];
        if (curr === undefined) break;
        const curTrim = curr.trim();
        const matchesList = ordered ? /^\d+\.\s+(.+)$/.exec(curTrim) : /^[-*]\s+(.+)$/.exec(curTrim);
        if (!matchesList || !matchesList[1]) break;
        items.push({ type: 'list_item', children: parseInlines(matchesList[1]) });
        lineIdx++;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    // 6. Paragraph
    const paragraphLines: string[] = [];
    while (lineIdx < allLines.length) {
      const pl = allLines[lineIdx];
      if (pl === undefined) break;
      const pt = pl.trim();
      if (
        !pt ||
        pt.startsWith('#') ||
        pt.startsWith('```') ||
        pt.startsWith('>') ||
        /^[-*]\s+/.test(pt) ||
        /^\d+\.\s+/.test(pt) ||
        /^(?:---|\*\*\*|___)\s*$/.test(pt)
      ) {
        break;
      }
      paragraphLines.push(pt);
      lineIdx++;
    }

    if (paragraphLines.length > 0) {
      blocks.push({ type: 'paragraph', children: parseInlines(paragraphLines.join(' ')) });
    }
  }

  return { type: 'doc', children: blocks, toc, readingMinutes };
}
