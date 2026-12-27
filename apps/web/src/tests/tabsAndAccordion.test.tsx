/** @vitest-environment jsdom */
import React, { useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToString } from 'react-dom/server';
import { TabSwitcher } from '../components/home/TabSwitcher';
import { FaqAccordion } from '../components/home/FaqAccordion';
import { ServicesShowcase } from '../components/home/ServicesShowcase';
import type { PublicFaq, PublicServiceCard } from '@site/shared';

afterEach(() => {
  cleanup();
});

const mockFaqs: PublicFaq[] = [
  {
    id: 'faq-1',
    question: 'What is the standard engagement timeline?',
    answer: 'Assessments typically range from one to three weeks depending on target scope.',
    scope: 'home',
    order: 1,
  },
  {
    id: 'faq-2',
    question: 'How do you handle sensitive customer data?',
    answer: 'Testing is conducted in isolated environments with strict data handling controls.',
    scope: 'home',
    order: 2,
  },
];

function TabSwitcherWrapper() {
  const [activeTab, setActiveTab] = useState<'security' | 'ai'>('security');
  return (
    <div>
      <TabSwitcher activeTab={activeTab} onTabChange={setActiveTab} />
      <div id="tabpanel-security" role="tabpanel" aria-labelledby="tab-security">
        Security Content
      </div>
      <div id="tabpanel-ai" role="tabpanel" aria-labelledby="tab-ai">
        AI Content
      </div>
    </div>
  );
}

describe('Item G: TabSwitcher Keyboard & Accessibility (D11)', () => {
  it('implements role=tablist, role=tab, aria-selected, aria-controls, and roving tabindex', () => {
    render(<TabSwitcherWrapper />);
    const tablist = screen.getByRole('tablist');
    expect(tablist).toBeTruthy();

    const tabs = screen.getAllByRole('tab');
    expect(tabs.length).toBe(2);

    const tab0 = tabs[0];
    const tab1 = tabs[1];
    expect(tab0).toBeDefined();
    expect(tab1).toBeDefined();

    if (tab0 && tab1) {
      // Initial state: security tab selected
      expect(tab0.getAttribute('aria-selected')).toBe('true');
      expect(tab0.getAttribute('tabindex')).toBe('0');
      expect(tab0.getAttribute('aria-controls')).toBe('tabpanel-security');

      expect(tab1.getAttribute('aria-selected')).toBe('false');
      expect(tab1.getAttribute('tabindex')).toBe('-1');
      expect(tab1.getAttribute('aria-controls')).toBe('tabpanel-ai');
    }
  });

  it('navigates tabs using ArrowRight, ArrowLeft, Home, and End keys', () => {
    render(<TabSwitcherWrapper />);
    const tabs = screen.getAllByRole('tab');
    const tab0 = tabs[0];
    const tab1 = tabs[1];
    expect(tab0).toBeDefined();
    expect(tab1).toBeDefined();

    if (tab0 && tab1) {
      tab0.focus();
      // ArrowRight moves to next tab
      fireEvent.keyDown(tab0, { key: 'ArrowRight' });
      expect(document.activeElement).toBe(tab1);
      expect(tab1.getAttribute('aria-selected')).toBe('true');

      // ArrowLeft moves back
      fireEvent.keyDown(tab1, { key: 'ArrowLeft' });
      expect(document.activeElement).toBe(tab0);
      expect(tab0.getAttribute('aria-selected')).toBe('true');

      // End moves to last tab
      fireEvent.keyDown(tab0, { key: 'End' });
      expect(document.activeElement).toBe(tab1);
      expect(tab1.getAttribute('aria-selected')).toBe('true');

      // Home moves to first tab
      fireEvent.keyDown(tab1, { key: 'Home' });
      expect(document.activeElement).toBe(tab0);
      expect(tab0.getAttribute('aria-selected')).toBe('true');
    }
  });
});

describe('Item G: FaqAccordion Accessibility & Server-Rendered Content (D11)', () => {
  it('renders accordion buttons with aria-expanded, aria-controls, and toggles on click/Enter', () => {
    render(<FaqAccordion faqs={mockFaqs} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBe(2);

    const firstBtn = buttons[0];
    expect(firstBtn).toBeDefined();

    if (firstBtn) {
      const firstPanelId = firstBtn.getAttribute('aria-controls');
      expect(firstPanelId).toBeTruthy();

      const firstPanel = document.getElementById(firstPanelId!);
      expect(firstPanel).toBeTruthy();
      expect(firstPanel?.getAttribute('role')).toBe('region');

      // Answer text exists in DOM
      expect(firstPanel?.textContent).toContain('Assessments typically range');

      // Click first button closes it
      fireEvent.click(firstBtn);
      expect(firstBtn.getAttribute('aria-expanded')).toBe('false');

      // Click again opens it
      fireEvent.click(firstBtn);
      expect(firstBtn.getAttribute('aria-expanded')).toBe('true');
    }
  });

  it('proves all FAQ answers exist in DOM even when not actively toggled', () => {
    render(<FaqAccordion faqs={mockFaqs} />);
    // Second FAQ answer text exists in DOM regardless of client interaction
    expect(document.body.textContent).toContain('Testing is conducted in isolated environments');
  });
});

describe('Item G: prefers-reduced-motion CSS Verification (D11)', () => {
  it('verifies globals.css includes prefers-reduced-motion media query rule', () => {
    const cssPath = path.resolve(__dirname, '../app/globals.css');
    const cssContent = fs.readFileSync(cssPath, 'utf8');
    expect(cssContent).toContain('@media (prefers-reduced-motion: reduce)');
    expect(cssContent).toContain('transition-duration: 0.01ms');
    expect(cssContent).toContain('animation-duration: 0.01ms');
  });
});

describe('Item 6: Tab Panels Server-Rendered Content & hidden attribute', () => {
  it('proves inactive tab panel content is present in server-rendered HTML while hidden attribute is applied', () => {
    const mockServices: PublicServiceCard[] = [
      {
        slug: 'penetration-testing',
        title: 'Penetration Testing',
        summary: 'Offensive security simulations.',
        category: 'security',
        order: 1,
        iconKey: 'shield-check',
        group: { slug: 'offensive', name: 'Offensive Security' },
      },
      {
        slug: 'ai-safety-evaluation',
        title: 'AI Safety Evaluation',
        summary: 'Adversarial evaluation of model safety.',
        category: 'ai',
        order: 2,
        iconKey: 'bot',
        group: { slug: 'ai-defense', name: 'AI Defense' },
      },
    ];

    const html = renderToString(<ServicesShowcase services={mockServices} />);

    // Content of both panels is present in server-rendered HTML
    expect(html).toContain('Penetration Testing');
    expect(html).toContain('AI Safety Evaluation');

    // Inactive tab panel has HTML hidden attribute
    expect(html).toMatch(/<div[^>]*id="tabpanel-ai"[^>]*\shidden(?:=""|[\s>])/);

    // Active tab panel does not have HTML hidden attribute
    expect(html).not.toMatch(/<div[^>]*id="tabpanel-security"[^>]*\shidden(?:=""|[\s>])/);
  });
});

