/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { ProcessSteps } from '../components/home/ProcessSteps';

afterEach(() => {
  cleanup();
});

describe('M11-2 ITEM C: Our Methodology section (ValueCardRow)', () => {
  it('renders section with id="methodology" and SectionHeader "Our Methodology"', () => {
    const { container } = render(<ProcessSteps />);

    const section = container.querySelector('section#methodology');
    expect(section, 'Section must have id="methodology"').not.toBeNull();

    // SectionHeader assertions
    expect(screen.getByText('METHODOLOGY')).toBeDefined();
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading.textContent).toContain('Our');
    expect(heading.textContent).toContain('Methodology');
  });

  it('renders an ordered list (<ol>) with exactly 4 <li> items', () => {
    const { container } = render(<ProcessSteps />);

    const ol = container.querySelector('ol');
    expect(ol, 'Must render semantic <ol> list').not.toBeNull();

    const items = container.querySelectorAll('ol > li');
    expect(items.length, 'Must have exactly 4 <li> methodology steps').toBe(4);
  });

  it('renders all 4 existing steps and their text verbatim', () => {
    render(<ProcessSteps />);

    // Step 01
    expect(screen.getByText('01')).toBeDefined();
    expect(screen.getByRole('heading', { level: 3, name: 'Discovery & Scope' })).toBeDefined();
    expect(
      screen.getByText(
        'We define exact system boundaries, testing methodologies, and operational rules of engagement before technical execution begins.'
      )
    ).toBeDefined();

    // Step 02
    expect(screen.getByText('02')).toBeDefined();
    expect(screen.getByRole('heading', { level: 3, name: 'Technical Assessment' })).toBeDefined();
    expect(
      screen.getByText(
        'Hands-on adversary emulation, manual code review, and automated testing across target infrastructure and ML workflows.'
      )
    ).toBeDefined();

    // Step 03
    expect(screen.getByText('03')).toBeDefined();
    expect(screen.getByRole('heading', { level: 3, name: 'Reporting & Retesting' })).toBeDefined();
    expect(
      screen.getByText(
        'Deliver detailed technical findings with reproducible proof-of-concept steps, business impact analysis, and practical fixes.'
      )
    ).toBeDefined();

    // Step 04
    expect(screen.getByText('04')).toBeDefined();
    expect(screen.getByRole('heading', { level: 3, name: 'Remediation Support' })).toBeDefined();
    expect(
      screen.getByText(
        'We validate remediated code and configuration changes to confirm the vulnerability has been closed without unintended regression.'
      )
    ).toBeDefined();
  });

  it('renders subtle decorative connecting line on lg+ with aria-hidden="true"', () => {
    const { container } = render(<ProcessSteps />);

    const connectingLine = container.querySelector('[class*="connecting-line"]');
    expect(connectingLine, 'Connecting line element must exist').not.toBeNull();
    expect(connectingLine?.getAttribute('aria-hidden')).toBe('true');
  });

  it('contains no inline style attributes (style={{...}}) violating strict CSP', () => {
    const { container } = render(<ProcessSteps />);
    const elementsWithInlineStyle = container.querySelectorAll('[style]');
    expect(elementsWithInlineStyle.length).toBe(0);
  });
});
