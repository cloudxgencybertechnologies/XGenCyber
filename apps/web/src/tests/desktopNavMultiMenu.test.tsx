/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { DesktopNav } from '../components/layout/DesktopNav';
import { buildNavModel } from '../lib/navModel';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
}));

const mockModel = buildNavModel({ services: [], groups: [] });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('M12-1 ITEM D: DesktopNav multi-menu triggers and state', () => {
  it('renders triggers for Services, Company, and Resources with aria-controls and aria-expanded', () => {
    render(<DesktopNav model={mockModel} />);

    const servicesBtn = screen.getByRole('button', { name: /services/i });
    expect(servicesBtn.getAttribute('id')).toBe('services-menu-button');
    expect(servicesBtn.getAttribute('aria-controls')).toBe('services-mega-menu');
    expect(servicesBtn.getAttribute('aria-expanded')).toBe('false');

    const companyBtn = screen.getByRole('button', { name: /company/i });
    expect(companyBtn.getAttribute('id')).toBe('company-menu-button');
    expect(companyBtn.getAttribute('aria-controls')).toBe('company-mega-menu');
    expect(companyBtn.getAttribute('aria-expanded')).toBe('false');

    const resourcesBtn = screen.getByRole('button', { name: /resources/i });
    expect(resourcesBtn.getAttribute('id')).toBe('resources-menu-button');
    expect(resourcesBtn.getAttribute('aria-controls')).toBe('resources-mega-menu');
    expect(resourcesBtn.getAttribute('aria-expanded')).toBe('false');

    // Contact remains a plain link
    const contactLink = screen.getByRole('link', { name: /contact/i });
    expect(contactLink.getAttribute('href')).toBe('/contact');
  });

  it('keeps only ONE panel open at a time when switching triggers', () => {
    render(<DesktopNav model={mockModel} />);

    const servicesBtn = screen.getByRole('button', { name: /services/i });
    const companyBtn = screen.getByRole('button', { name: /company/i });
    const resourcesBtn = screen.getByRole('button', { name: /resources/i });

    const servicesPanel = document.getElementById('services-mega-menu');
    const companyPanel = document.getElementById('company-mega-menu');
    const resourcesPanel = document.getElementById('resources-mega-menu');

    // Open Services
    fireEvent.click(servicesBtn);
    expect(servicesBtn.getAttribute('aria-expanded')).toBe('true');
    expect(companyBtn.getAttribute('aria-expanded')).toBe('false');
    expect(servicesPanel?.hasAttribute('hidden')).toBe(false);
    expect(companyPanel?.hasAttribute('hidden')).toBe(true);

    // Switch to Company: Services closes immediately, Company opens
    fireEvent.pointerEnter(companyBtn, { pointerType: 'mouse' });
    expect(servicesBtn.getAttribute('aria-expanded')).toBe('false');
    expect(companyBtn.getAttribute('aria-expanded')).toBe('true');
    expect(servicesPanel?.hasAttribute('hidden')).toBe(true);
    expect(companyPanel?.hasAttribute('hidden')).toBe(false);

    // Switch to Resources: Company closes immediately, Resources opens
    fireEvent.pointerEnter(resourcesBtn, { pointerType: 'mouse' });
    expect(companyBtn.getAttribute('aria-expanded')).toBe('false');
    expect(resourcesBtn.getAttribute('aria-expanded')).toBe('true');
    expect(companyPanel?.hasAttribute('hidden')).toBe(true);
    expect(resourcesPanel?.hasAttribute('hidden')).toBe(false);
  });

  it('ArrowDown on Company trigger opens and focuses first real link (Our Team)', () => {
    render(<DesktopNav model={mockModel} />);
    const companyBtn = screen.getByRole('button', { name: /company/i });

    fireEvent.keyDown(companyBtn, { key: 'ArrowDown' });
    expect(companyBtn.getAttribute('aria-expanded')).toBe('true');

    const firstRealLink = screen.getByRole('link', { name: /^Our Team/i });
    expect(document.activeElement).toBe(firstRealLink);
  });

  it('ArrowDown on Resources trigger opens and focuses first real link (Cyber Security Resources), skipping coming soon Blog', () => {
    render(<DesktopNav model={mockModel} />);
    const resourcesBtn = screen.getByRole('button', { name: /resources/i });

    fireEvent.keyDown(resourcesBtn, { key: 'ArrowDown' });
    expect(resourcesBtn.getAttribute('aria-expanded')).toBe('true');

    const firstRealLink = screen.getByRole('link', { name: /^Cyber Security Resources/i });
    expect(document.activeElement).toBe(firstRealLink);
  });

  it('Escape closes active menu and returns focus to THAT specific menu trigger', () => {
    render(<DesktopNav model={mockModel} />);
    const companyBtn = screen.getByRole('button', { name: /company/i });

    fireEvent.click(companyBtn);
    expect(companyBtn.getAttribute('aria-expanded')).toBe('true');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(companyBtn.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(companyBtn);

    const resourcesBtn = screen.getByRole('button', { name: /resources/i });
    fireEvent.click(resourcesBtn);
    expect(resourcesBtn.getAttribute('aria-expanded')).toBe('true');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(resourcesBtn.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(resourcesBtn);
  });

  it('reaches /company via Company footer link and /resources via Resources CTA', () => {
    render(<DesktopNav model={mockModel} />);

    // In Company panel
    const companyBtn = screen.getByRole('button', { name: /company/i });
    fireEvent.click(companyBtn);
    const companyFooterLink = screen.getByRole('link', { name: /About the company/i });
    expect(companyFooterLink.getAttribute('href')).toBe('/company');

    // In Resources panel
    const resourcesBtn = screen.getByRole('button', { name: /resources/i });
    fireEvent.click(resourcesBtn);
    const resourcesCta = screen.getByRole('link', { name: /Resources overview/i });
    expect(resourcesCta.getAttribute('href')).toBe('/resources');
  });

  it('closes panel when a link inside panel is clicked (including hash links)', () => {
    render(<DesktopNav model={mockModel} />);
    const companyBtn = screen.getByRole('button', { name: /company/i });
    fireEvent.click(companyBtn);
    expect(companyBtn.getAttribute('aria-expanded')).toBe('true');

    const teamLink = screen.getByRole('link', { name: /^Our Team/i });
    fireEvent.click(teamLink);
    expect(companyBtn.getAttribute('aria-expanded')).toBe('false');
  });
});
