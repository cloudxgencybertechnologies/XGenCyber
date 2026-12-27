/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MobileMenu } from '../components/layout/MobileMenu';
import { buildNavModel } from '../lib/navModel';

const mockModel = buildNavModel({ services: [], groups: [] });

beforeEach(() => {
  document.body.style.overflow = '';
});

afterEach(() => {
  cleanup();
});

describe('M12-1 ITEM E: MobileMenu with Company and Resources accordions', () => {
  it('renders all three accordions (Services, Company, Resources) collapsed by default in mobile drawer', () => {
    render(<MobileMenu model={mockModel} />);
    fireEvent.click(screen.getByRole('button', { name: /open menu/i }));

    const servicesBtn = screen.getByRole('button', { name: /^services/i });
    expect(servicesBtn.getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById('mobile-services-panel')?.hasAttribute('hidden')).toBe(true);

    const companyBtn = screen.getByRole('button', { name: /^company/i });
    expect(companyBtn.getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById('mobile-company-panel')?.hasAttribute('hidden')).toBe(true);

    const resourcesBtn = screen.getByRole('button', { name: /^resources/i });
    expect(resourcesBtn.getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById('mobile-resources-panel')?.hasAttribute('hidden')).toBe(true);
  });

  it('Company accordion expands, renders real links and coming-soon items, and excludes coming soon from focus trap', () => {
    render(<MobileMenu model={mockModel} />);
    fireEvent.click(screen.getByRole('button', { name: /open menu/i }));

    const companyBtn = screen.getByRole('button', { name: /^company/i });
    fireEvent.click(companyBtn);
    expect(companyBtn.getAttribute('aria-expanded')).toBe('true');

    const panel = document.getElementById('mobile-company-panel');
    expect(panel?.hasAttribute('hidden')).toBe(false);

    // Real links
    const teamLink = screen.getByRole('link', { name: 'Our Team' });
    expect(teamLink.getAttribute('href')).toBe('/company#team');

    const productsLink = screen.getByRole('link', { name: 'Our Products' });
    expect(productsLink.getAttribute('href')).toBe('/products');

    const careerLink = screen.getByRole('link', { name: 'Career' });
    expect(careerLink.getAttribute('href')).toBe('/company#careers');

    const internshipLink = screen.getByRole('link', { name: 'Internship' });
    expect(internshipLink.getAttribute('href')).toBe('/company#careers');

    // Coming soon items are not links
    const comingSoonLabels = ['Testimonials', 'Gallery'];
    for (const label of comingSoonLabels) {
      expect(screen.queryByRole('link', { name: label })).toBeNull();
      const comingSoonEl = panel?.querySelector(`[data-coming-soon="true"]`);
      expect(comingSoonEl).not.toBeNull();
    }

    // Focus trap must NOT include coming soon items
    const dialog = screen.getByRole('dialog');
    const focusables = dialog.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    for (const el of Array.from(focusables)) {
      expect(el.getAttribute('data-coming-soon')).toBeNull();
    }

    // Clicking a real link closes drawer
    fireEvent.click(teamLink);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Resources accordion expands and renders Cyber Security Resources link and coming soon items', () => {
    render(<MobileMenu model={mockModel} />);
    fireEvent.click(screen.getByRole('button', { name: /open menu/i }));

    const resourcesBtn = screen.getByRole('button', { name: /^resources/i });
    fireEvent.click(resourcesBtn);
    expect(resourcesBtn.getAttribute('aria-expanded')).toBe('true');

    const panel = document.getElementById('mobile-resources-panel');
    expect(panel?.hasAttribute('hidden')).toBe(false);

    const csLink = screen.getByRole('link', { name: 'Cyber Security Resources' });
    expect(csLink.getAttribute('href')).toBe('/resources');

    // Coming soon items
    expect(screen.queryByRole('link', { name: 'Blog' })).toBeNull();
    expect(panel?.textContent).toContain('Blog');
    expect(panel?.textContent).toContain('Downloads');
  });
});
