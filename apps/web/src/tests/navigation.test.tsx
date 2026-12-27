/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { DesktopNav } from '../components/layout/DesktopNav';
import { MobileMenu } from '../components/layout/MobileMenu';
import { Footer } from '../components/layout/Footer';
import type { PublicServiceCard, PublicServiceGroup } from '@site/shared';
import { buildNavModel } from '../lib/navModel';

vi.mock('next/navigation', () => ({
  usePathname: () => '/company',
}));

const mockServices: PublicServiceCard[] = [
  { slug: 'penetration-testing', title: 'Penetration Testing', category: 'security', group: { slug: 'offensive', name: 'Offensive Security' }, summary: 'Simulated adversary attacks.', iconKey: 'scan-search', order: 1 },
  { slug: 'managed-detection', title: 'Managed Detection', category: 'security', group: { slug: 'defensive', name: 'Defensive Security' }, summary: 'Continuous monitoring.', iconKey: 'siren', order: 2 },
  { slug: 'ai-automation', title: 'AI Automation', category: 'ai', group: { slug: 'automation', name: 'Automation' }, summary: 'Workflow automation.', iconKey: 'workflow', order: 1 },
];

const mockGroups: PublicServiceGroup[] = [
  { slug: 'offensive', name: 'Offensive Security', category: 'security', order: 1 },
  { slug: 'defensive', name: 'Defensive Security', category: 'security', order: 2 },
  { slug: 'automation', name: 'Automation', category: 'ai', order: 1 },
];

const mockModel = buildNavModel({ services: mockServices, groups: mockGroups });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('M11-4 ITEM F: DesktopNav disclosure mega menu', () => {
  it('renders disclosure trigger with aria-expanded and aria-controls matching panel id, no aria-haspopup', () => {
    render(<DesktopNav model={mockModel} />);
    const trigger = screen.getByRole('button', { name: /services/i });
    expect(trigger.getAttribute('aria-haspopup')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    const panelId = trigger.getAttribute('aria-controls');
    expect(panelId).toBe('services-mega-menu');
    const panel = document.getElementById(panelId!);
    expect(panel?.hasAttribute('hidden')).toBe(true);

    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(panel?.hasAttribute('hidden')).toBe(false);

    fireEvent.keyDown(trigger, { key: ' ' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes on Escape and returns focus to trigger', () => {
    render(<DesktopNav model={mockModel} />);
    const trigger = screen.getByRole('button', { name: /services/i });
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('opens on ArrowDown from trigger and focuses first link in panel', () => {
    render(<DesktopNav model={mockModel} />);
    const trigger = screen.getByRole('button', { name: /services/i });

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById('services-mega-menu');
    expect(document.activeElement).toBe(panel?.querySelector('a[href]'));
  });

  it('closes on outside pointerdown and when focus leaves the container', () => {
    const { container } = render(
      <div>
        <DesktopNav model={mockModel} />
        <button type="button" id="outside-btn">Outside</button>
      </div>
    );
    const trigger = screen.getByRole('button', { name: /services/i });
    const outsideBtn = screen.getByRole('button', { name: /outside/i });

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    fireEvent.pointerDown(outsideBtn);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    fireEvent.blur(container.querySelector('nav')!, { relatedTarget: outsideBtn });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('handles mouse hover open and 150ms delay close, ignores touch pointer', () => {
    vi.useFakeTimers();
    render(<DesktopNav model={mockModel} />);
    const trigger = screen.getByRole('button', { name: /services/i });
    const panel = document.getElementById('services-mega-menu')!;

    // Touch pointerType does not open on hover
    fireEvent.pointerEnter(trigger, { pointerType: 'touch' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    // Mouse pointerType opens
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    // Leave trigger, enter panel within 150ms cancels timer
    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(50); });
    fireEvent.pointerEnter(panel, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(200); });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    // Leave panel and let 150ms expire
    fireEvent.pointerLeave(panel, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(150); });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('renders featured list, columns, View all services, active aria-current, and closes on link click', () => {
    render(<DesktopNav model={mockModel} />);
    const trigger = screen.getByRole('button', { name: /services/i });
    fireEvent.click(trigger);

    const panel = document.getElementById('services-mega-menu')!;
    expect(panel.textContent).toContain('Featured services');
    expect(panel.textContent).toContain('Cybersecurity Services');
    expect(panel.textContent).toContain('AI Solutions');
    expect(panel.textContent).toContain('View all services');

    const links = Array.from(panel.querySelectorAll('a'));
    expect(links.some((l) => l.getAttribute('href') === '/services')).toBe(true);
    expect(links.some((l) => l.getAttribute('href') === '/services/penetration-testing')).toBe(true);

    for (const link of links) {
      expect(link.getAttribute('href')).not.toContain('admin');
      expect(link.hasAttribute('style')).toBe(false);
    }

    // Company is now a disclosure trigger; the /company link is reachable inside the company panel
    expect(screen.getByRole('button', { name: /company/i })).toBeDefined();
    const companyPanel = document.getElementById('company-mega-menu');
    expect(companyPanel?.querySelector('a[href="/company"]')).not.toBeNull();

    // Activating a link closes the panel
    fireEvent.click(links[0]!);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('M11-4 ITEM F: MobileMenu and MobileServicesAccordion', () => {
  beforeEach(() => { document.body.style.overflow = ''; });

  it('toggles mobile menu, manages body scroll lock, and traps focus', () => {
    const { unmount } = render(<MobileMenu model={mockModel} />);
    const trigger = screen.getByRole('button', { name: /open menu/i });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.body.style.overflow).toBe('');

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');

    const dialog = screen.getByRole('dialog');
    const focusables = dialog.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    expect(focusables.length).toBeGreaterThan(1);
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;

    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    first.focus();
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('drawer services accordion is collapsed by default and expands on click', () => {
    render(<MobileMenu model={mockModel} />);
    fireEvent.click(screen.getByRole('button', { name: /open menu/i }));

    const accordionBtn = screen.getByRole('button', { name: /services/i });
    expect(accordionBtn.getAttribute('aria-expanded')).toBe('false');
    const panel = document.getElementById('mobile-services-panel');
    expect(panel?.hasAttribute('hidden')).toBe(true);

    fireEvent.click(accordionBtn);
    expect(accordionBtn.getAttribute('aria-expanded')).toBe('true');
    expect(panel?.hasAttribute('hidden')).toBe(false);
    expect(panel?.textContent).toContain('Cybersecurity Services');
    expect(panel?.textContent).toContain('AI Solutions');
    expect(panel?.textContent).toContain('View all services');

    const serviceLink = screen.getByRole('link', { name: 'Penetration Testing' });
    expect(serviceLink.getAttribute('href')).toBe('/services/penetration-testing');
  });
});

describe('Item F: Footer and Navigation Security (D10, D14)', () => {
  it('Footer renders landmark region with correct links and NO admin links', async () => {
    const { container } = render(await Footer({ services: mockServices, social: {} }));
    expect(screen.getByRole('contentinfo')).toBeTruthy();

    const links = container.querySelectorAll('a');
    for (const link of links) {
      const href = link.getAttribute('href') || '';
      expect(href.toLowerCase()).not.toContain('admin');
      if (href.startsWith('http')) {
        expect(link.getAttribute('rel')).toContain('noopener');
      }
    }
  });

  it('footer renders only API-derived service links and links to /services if list is empty', async () => {
    const customServices: PublicServiceCard[] = [
      { slug: 'custom-audit', title: 'Custom Audit', category: 'security', group: { slug: 'audit', name: 'Security Audit' }, summary: 'Audit service.', iconKey: 'shield-check', order: 1 },
    ];

    const { container: c1 } = render(await Footer({ services: customServices, social: {} }));
    expect(c1.textContent).toContain('Custom Audit');
    expect(c1.innerHTML).toContain('/services/custom-audit');

    cleanup();

    const { container: c2 } = render(await Footer({ services: [], social: {} }));
    expect(c2.textContent).toContain('All Services');
    expect(c2.innerHTML).toContain('/services');
  });

  it('renders social section only when configured', async () => {
    const { container: cNoSocial } = render(await Footer({ services: mockServices, social: {} }));
    expect(cNoSocial.innerHTML).not.toContain('https://github.com/my-test-company');
    expect(cNoSocial.querySelector('[data-testid="social-links"]')).toBeNull();

    cleanup();

    const socialConfig = { github: 'https://github.com/my-test-company', linkedin: 'https://linkedin.com/company/my-test-company' };
    const { container: cWithSocial } = render(await Footer({ services: mockServices, social: socialConfig }));
    expect(cWithSocial.innerHTML).toContain('https://github.com/my-test-company');
    expect(cWithSocial.innerHTML).toContain('https://linkedin.com/company/my-test-company');
  });
});
