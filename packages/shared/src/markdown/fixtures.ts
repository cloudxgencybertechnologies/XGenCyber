export interface MarkdownFixture {
  id: string;
  name: string;
  markdown: string;
  expectedTextContains?: string[];
  forbiddenStrings?: string[];
}

export const SHARED_MARKDOWN_FIXTURES: MarkdownFixture[] = [
  {
    id: 'script-tag',
    name: 'Raw script tag',
    markdown: 'Hello <script>alert("xss")</script> World',
    forbiddenStrings: ['<script>', 'alert("xss")'],
    expectedTextContains: ['Hello', 'World'],
  },
  {
    id: 'onerror-attr',
    name: 'Onerror HTML injection',
    markdown: 'Test <img src="x" onerror="alert(1)"> image',
    forbiddenStrings: ['<img', 'onerror='],
    expectedTextContains: ['Test', 'image'],
  },
  {
    id: 'javascript-scheme',
    name: 'javascript: link',
    markdown: '[Click here](javascript:alert("pwned"))',
    forbiddenStrings: ['javascript:alert'],
    expectedTextContains: ['Click here'],
  },
  {
    id: 'mixed-case-javascript',
    name: 'Mixed case JaVaScRiPt: link',
    markdown: '[Click here](JaVaScRiPt:alert(1))',
    forbiddenStrings: ['JaVaScRiPt:', 'javascript:'],
    expectedTextContains: ['Click here'],
  },
  {
    id: 'whitespace-control-javascript',
    name: 'Leading whitespace and control characters in javascript scheme',
    markdown: '[Click here](\r\n\t \x00javascript:alert(1))',
    forbiddenStrings: ['javascript:'],
    expectedTextContains: ['Click here'],
  },
  {
    id: 'url-encoded-scheme',
    name: 'URL-encoded scheme trick (jav%61script:)',
    markdown: '[Click here](jav%61script:alert(1))',
    forbiddenStrings: ['jav%61script:', 'javascript:'],
    expectedTextContains: ['Click here'],
  },
  {
    id: 'data-scheme',
    name: 'data: protocol link',
    markdown: '[Payload](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
    forbiddenStrings: ['data:text/html'],
    expectedTextContains: ['Payload'],
  },
  {
    id: 'vbscript-scheme',
    name: 'vbscript: scheme link',
    markdown: '[Windows Exploit](vbscript:msgbox("test"))',
    forbiddenStrings: ['vbscript:msgbox'],
    expectedTextContains: ['Windows Exploit'],
  },
  {
    id: 'nested-links',
    name: 'Nested link syntax',
    markdown: '[[inner link](https://example.com/inner)](https://example.com/outer)',
    expectedTextContains: ['inner link'],
  },
  {
    id: 'reference-links',
    name: 'Reference style link',
    markdown: '[Read our report][1]\n\n[1]: https://example.com/report',
    expectedTextContains: ['Read our report'],
  },
  {
    id: 'html-entities',
    name: 'HTML entities',
    markdown: '&lt;b&gt;bold text&lt;/b&gt;',
    expectedTextContains: ['&lt;b&gt;bold text&lt;/b&gt;'],
  },
  {
    id: 'raw-html-tags',
    name: 'Raw div and span HTML tags',
    markdown: '<div><span class="bad">Styled content</span></div>',
    forbiddenStrings: ['<div>', '<span class="bad">', '</div>'],
    expectedTextContains: ['Styled content'],
  },
  {
    id: 'unclosed-code-fence',
    name: 'Unclosed code fence',
    markdown: '```typescript\nconst token = "secure-value";\n// no closing fence',
    expectedTextContains: ['const token = "secure-value";'],
  },
  {
    id: 'extremely-long-line',
    name: 'Extremely long line (> 10,000 characters)',
    markdown: 'Start ' + 'A'.repeat(12000) + ' End',
    expectedTextContains: ['Start'],
  },
  {
    id: 'deeply-nested-lists',
    name: 'Deeply nested list syntax',
    markdown: '- Item 1\n  - Item 2\n    - Item 3\n      - Item 4\n        - Item 5\n          - Item 6\n            - Item 7',
    expectedTextContains: ['Item 1', 'Item 2', 'Item 3'],
  },
  {
    id: 'comprehensive-post',
    name: 'Standard complete blog post with formatting and links',
    markdown: `# Main Article Title
This is the opening paragraph with **bold text**, *italic text*, and \`inline code\`.

---

## Technical Deep Dive
Detailed explanation of vulnerability analysis.

> "Security is a process, not a state of being."

1. Discovery phase
2. Verification phase
3. Remediation phase

- OWASP Top 10 guidelines
- NIST Cybersecurity Framework

Visit our [Contact Page](/contact) or check external [OWASP Project](https://owasp.org).

\`\`\`bash
nmap -sV -sC -p- 192.168.1.1
\`\`\`
`,
    expectedTextContains: [
      'Main Article Title',
      'Technical Deep Dive',
      'bold text',
      'italic text',
      'inline code',
      'Security is a process',
      'Discovery phase',
      'OWASP Top 10 guidelines',
      'Contact Page',
      'OWASP Project',
      'nmap -sV',
    ],
  },
];
