/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';

vi.mock('next/font/google', () => ({
  Inter: () => ({ variable: 'var-inter' }),
  Instrument_Serif: () => ({ variable: 'var-serif' }),
  JetBrains_Mono: () => ({ variable: 'var-mono' }),
}));

import { Logo } from '../components/ui/Logo';
import { siteConfig } from '../config/site';
import * as layoutModule from '../app/layout';

afterEach(() => {
  cleanup();
});

describe('M12-18: Brand Identity - Logo, Header, Footer & Viewport', () => {
  it('Logo renders mark image with explicit width/height, alt="", and rounded-full overflow-hidden', () => {
    const { container } = render(<Logo height={32} />);
    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe('/images/logo-mark.webp');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('width')).toBe('32');
    expect(img?.getAttribute('height')).toBe('32');
    expect(img?.className).toContain('rounded-full');
    expect(img?.className).toContain('overflow-hidden');
  });

  it('Logo renders live brand text with XGen in white, Cyber in red, and TECHNOLOGIES in steel', () => {
    render(<Logo height={32} />);
    
    // Prefix "XGen" in white
    const xgenSpan = screen.getByText('XGen');
    expect(xgenSpan).toBeDefined();
    expect(xgenSpan.className).toContain('text-white');

    // Accent "Cyber" in red
    const cyberSpan = screen.getByText('Cyber');
    expect(cyberSpan).toBeDefined();
    expect(cyberSpan.className).toContain('text-red');

    // Subtitle "TECHNOLOGIES" in steel with tracking-widest
    const techSpan = screen.getByText('TECHNOLOGIES');
    expect(techSpan).toBeDefined();
    expect(techSpan.className).toContain('text-steel');
    expect(techSpan.className).toContain('uppercase');
  });

  it('verifies siteConfig exports official XGenCyber brand constants', () => {
    expect(siteConfig.siteName).toBe('XGenCyber Technologies');
    expect((siteConfig as { shortName?: string }).shortName).toBe('XGenCyber');
    expect(siteConfig.tagline).toBe('Secure Today. Safer Tomorrow.');
  });

  it('verifies layout.tsx exports viewport with themeColor #0A0A0C', () => {
    const viewport = (layoutModule as { viewport?: { themeColor?: string } }).viewport;
    expect(viewport).toBeDefined();
    expect(viewport?.themeColor).toBe('#0A0A0C');
  });
});
