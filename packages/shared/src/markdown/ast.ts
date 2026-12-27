export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3 | 4;
}

export type MarkdownInlineNode =
  | { type: 'text'; value: string }
  | { type: 'strong'; children: MarkdownInlineNode[] }
  | { type: 'emphasis'; children: MarkdownInlineNode[] }
  | { type: 'inline_code'; value: string }
  | { type: 'link'; href: string; isExternal: boolean; children: MarkdownInlineNode[] };

export interface ListItemNode {
  type: 'list_item';
  children: MarkdownInlineNode[];
}

export type MarkdownBlockNode =
  | { type: 'heading'; level: 2 | 3 | 4; id: string; children: MarkdownInlineNode[] }
  | { type: 'paragraph'; children: MarkdownInlineNode[] }
  | { type: 'code_block'; language?: string; code: string }
  | { type: 'blockquote'; children: MarkdownInlineNode[] }
  | { type: 'list'; ordered: boolean; items: ListItemNode[] }
  | { type: 'thematic_break' };

export interface MarkdownDoc {
  type: 'doc';
  children: MarkdownBlockNode[];
  toc: TocItem[];
  readingMinutes: number;
}

