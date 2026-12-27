/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { SHARED_MARKDOWN_FIXTURES } from '@site/shared';
import { SafeMarkdown } from '../lib/safeMarkdown';

describe('SafeMarkdown Component (M12-4)', () => {
  it('renders all shared markdown fixtures safely without XSS or crashing', () => {
    for (const fixture of SHARED_MARKDOWN_FIXTURES) {
      const { container } = render(<SafeMarkdown content={fixture.markdown} />);
      const html = container.innerHTML;

      if (fixture.forbiddenStrings) {
        for (const forbidden of fixture.forbiddenStrings) {
          expect(html).not.toContain(forbidden);
        }
      }

      if (fixture.expectedTextContains) {
        for (const expected of fixture.expectedTextContains) {
          expect(container.textContent).toContain(expected);
        }
      }
    }
  });

  it('renders external links with target="_blank", rel="noopener noreferrer nofollow", and accessible hint', () => {
    const markdown = 'Visit [Example Site](https://example.com) for details.';
    const { container } = render(<SafeMarkdown content={markdown} />);
    const link = container.querySelector('a');

    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe('https://example.com');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer nofollow');
    expect(link?.textContent).toContain('(opens in new tab)');
  });

  it('renders internal relative links without external attributes', () => {
    const markdown = 'Read our [Contact](/contact) page.';
    const { container } = render(<SafeMarkdown content={markdown} />);
    const link = container.querySelector('a');

    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe('/contact');
    expect(link?.getAttribute('target')).toBeNull();
    expect(link?.getAttribute('rel')).toBeNull();
  });

  it('renders headings with correct levels and ids', () => {
    const markdown = '# Top Level Treated As H2\n\n### Subsection Title';
    const { container } = render(<SafeMarkdown content={markdown} />);

    const h2 = container.querySelector('h2');
    expect(h2).not.toBeNull();
    expect(h2?.id).toBe('top-level-treated-as-h2');
    expect(h2?.textContent).toBe('Top Level Treated As H2');

    const h3 = container.querySelector('h3');
    expect(h3).not.toBeNull();
    expect(h3?.id).toBe('subsection-title');
    expect(h3?.textContent).toBe('Subsection Title');
  });
});
