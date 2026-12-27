import { describe, it, expect } from 'vitest';
import {
  isPlaceholder,
  hasRealContent,
  cleanText,
  cleanList,
  cleanAudience,
  cleanProcessSteps,
  cleanFaqs,
} from '../lib/contentGuards';

describe('M11-5 ITEM B: contentGuards placeholder filter', () => {
  describe('isPlaceholder', () => {
    it('returns true for bracket tokens at the start, middle, or entire string', () => {
      expect(isPlaceholder('[TO BE WRITTEN BY OWNER]')).toBe(true);
      expect(isPlaceholder('[COMPANY_NAME]')).toBe(true);
      expect(isPlaceholder('[OWNER TO DEFINE SCOPE]')).toBe(true);
      expect(isPlaceholder('Contact [COMPANY_NAME] for pricing')).toBe(true);
      expect(isPlaceholder('Delivery in [X] weeks')).toBe(true);
    });

    it('returns false for real text without brackets', () => {
      expect(isPlaceholder('Comprehensive offensive security testing.')).toBe(false);
      expect(isPlaceholder('Web Application Penetration Testing')).toBe(false);
      expect(isPlaceholder('ISO/IEC 27001')).toBe(false);
    });

    it('returns false for empty string or whitespace (cleanList/hasRealContent handles blanks)', () => {
      expect(isPlaceholder('')).toBe(false);
      expect(isPlaceholder('   ')).toBe(false);
    });

    it('handles non-string or undefined gracefully by returning false', () => {
      expect(isPlaceholder(undefined as unknown as string)).toBe(false);
      expect(isPlaceholder(null as unknown as string)).toBe(false);
    });
  });

  describe('hasRealContent', () => {
    it('returns true only for non-empty, non-placeholder text', () => {
      expect(hasRealContent('Real service summary text here.')).toBe(true);
    });

    it('returns false for empty, whitespace, and placeholder strings', () => {
      expect(hasRealContent('')).toBe(false);
      expect(hasRealContent('   ')).toBe(false);
      expect(hasRealContent('\n\t')).toBe(false);
      expect(hasRealContent('[TO BE WRITTEN BY OWNER]')).toBe(false);
      expect(hasRealContent('Includes [COMPANY_NAME] warranty.')).toBe(false);
      expect(hasRealContent(undefined)).toBe(false);
      expect(hasRealContent(null)).toBe(false);
    });
  });

  describe('cleanText', () => {
    it('returns trimmed string if real content, null otherwise', () => {
      expect(cleanText('  Real content here  ')).toBe('Real content here');
      expect(cleanText('[PLACEHOLDER]')).toBeNull();
      expect(cleanText('   ')).toBeNull();
      expect(cleanText(null)).toBeNull();
    });
  });

  describe('cleanList', () => {
    it('handles empty arrays', () => {
      expect(cleanList([])).toEqual([]);
      expect(cleanList(null)).toEqual([]);
      expect(cleanList(undefined)).toEqual([]);
    });

    it('removes empty strings and whitespace-only items', () => {
      expect(cleanList(['', '   ', '\t\n'])).toEqual([]);
    });

    it('removes bracket placeholder tokens wherever they appear', () => {
      const input = [
        '[TO BE WRITTEN BY OWNER]',
        'Executive vulnerability report with CVSS scoring',
        '[COMPANY_NAME] certified testers',
        'Raw scanner outputs in JSON/SARIF format',
      ];
      expect(cleanList(input)).toEqual([
        'Executive vulnerability report with CVSS scoring',
        'Raw scanner outputs in JSON/SARIF format',
      ]);
    });

    it('filters a mixed list of valid items, whitespace, and placeholders', () => {
      const input = [
        '  Valid item 1  ',
        '',
        '[HOLDER]',
        '   ',
        'Valid item 2',
        'Sentence with [TOKEN] inside',
        'Valid item 3',
      ];
      expect(cleanList(input)).toEqual([
        'Valid item 1',
        'Valid item 2',
        'Valid item 3',
      ]);
    });
  });

  describe('Structured item cleaners', () => {
    it('cleanAudience removes items with placeholder title or text', () => {
      const audience = [
        { title: 'Security Teams', text: 'CISOs and lead engineers.' },
        { title: '[AUDIENCE TITLE]', text: 'Description text.' },
        { title: 'Product Leads', text: 'Contact [COMPANY_NAME] to align.' },
        { title: 'DevOps', text: 'Platform engineers managing infra.' },
      ];
      expect(cleanAudience(audience)).toEqual([
        { title: 'Security Teams', text: 'CISOs and lead engineers.' },
        { title: 'DevOps', text: 'Platform engineers managing infra.' },
      ]);
    });

    it('cleanProcessSteps removes steps with placeholder title or text', () => {
      const steps = [
        { title: 'Scoping', text: 'Define boundaries and rules of engagement.' },
        { title: '[STEP 2]', text: 'Execution phase.' },
        { title: 'Remediation', text: 'Re-test after patches applied.' },
      ];
      expect(cleanProcessSteps(steps)).toEqual([
        { title: 'Scoping', text: 'Define boundaries and rules of engagement.' },
        { title: 'Remediation', text: 'Re-test after patches applied.' },
      ]);
    });

    it('cleanFaqs removes FAQs with placeholder question or answer', () => {
      const faqs = [
        { question: 'How long does a test take?', answer: 'Typically two to three weeks.' },
        { question: '[QUESTION HERE]', answer: 'Standard answer.' },
        { question: 'What is the pricing?', answer: 'Pricing is [TBD BY OWNER].' },
      ];
      expect(cleanFaqs(faqs)).toEqual([
        { question: 'How long does a test take?', answer: 'Typically two to three weeks.' },
      ]);
    });
  });
});
