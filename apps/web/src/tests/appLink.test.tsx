/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';

interface MockLinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href: string | { pathname?: string | null };
  children?: React.ReactNode;
}

// Mock next/link to distinctly observe when AppLink delegates to NextLink
vi.mock('next/link', () => {
  return {
    default: React.forwardRef<HTMLAnchorElement, MockLinkProps>(
      function MockNextLink({ href, children, ...props }, ref) {
        const hrefStr = typeof href === 'object' && href !== null ? href.pathname ?? '' : String(href);
        return (
          <a ref={ref} href={hrefStr} data-next-link="true" {...props}>
            {children}
          </a>
        );
      },
    ),
  };
});

import { AppLink, extractPathname, toHrefString } from '../components/AppLink';

afterEach(() => {
  cleanup();
});

describe('AppLink component unit tests (M9-4 ITEM C)', () => {
  describe('extractPathname & toHrefString helpers', () => {
    it('extracts path without query or hash', () => {
      expect(extractPathname('/contact')).toBe('/contact');
      expect(extractPathname('/contact?quote=1')).toBe('/contact');
      expect(extractPathname('/contact#top')).toBe('/contact');
      expect(extractPathname('/contact?quote=1#top')).toBe('/contact');
      expect(extractPathname('/services/cloud-pentest')).toBe('/services/cloud-pentest');
      expect(extractPathname('/services/cloud-pentest?tab=faq#pricing')).toBe('/services/cloud-pentest');
      expect(extractPathname('/')).toBe('/');
      expect(extractPathname('/services')).toBe('/services');
      expect(extractPathname('/company')).toBe('/company');
    });

    it('extracts path from UrlObject', () => {
      expect(extractPathname({ pathname: '/contact' })).toBe('/contact');
      expect(extractPathname({ pathname: '/services/offensive' })).toBe('/services/offensive');
      expect(extractPathname({ pathname: '/services' })).toBe('/services');
    });

    it('converts UrlObject to href string with query and hash', () => {
      expect(toHrefString('/contact')).toBe('/contact');
      expect(toHrefString({ pathname: '/contact', query: { plan: 'enterprise' }, hash: 'quote' })).toBe(
        '/contact?plan=enterprise#quote',
      );
      expect(toHrefString({ pathname: '/services/test', query: 'key=val', hash: '#anchor' })).toBe(
        '/services/test?key=val#anchor',
      );
    });
  });

  describe('Route-dependent rendering', () => {
    it('renders a plain <a> (forcing full document load) for /contact', () => {
      render(
        <AppLink href="/contact" className="contact-link" aria-label="Contact Us">
          Contact
        </AppLink>,
      );
      const link = screen.getByRole('link', { name: /contact/i });
      expect(link.getAttribute('href')).toBe('/contact');
      expect(link.getAttribute('class')).toContain('contact-link');
      expect(link.getAttribute('aria-label')).toBe('Contact Us');
      // Must NOT be rendered by NextLink
      expect(link.getAttribute('data-next-link')).toBeNull();
    });

    it('renders a plain <a> for /contact with query and hash', () => {
      render(<AppLink href="/contact?service=audit#quote">Contact Form</AppLink>);
      const link = screen.getByRole('link', { name: /contact form/i });
      expect(link.getAttribute('href')).toBe('/contact?service=audit#quote');
      expect(link.getAttribute('data-next-link')).toBeNull();
    });

    it('renders a plain <a> for /services/<slug>', () => {
      render(<AppLink href="/services/cloud-penetration-testing">Cloud Pentest</AppLink>);
      const link = screen.getByRole('link', { name: /cloud pentest/i });
      expect(link.getAttribute('href')).toBe('/services/cloud-penetration-testing');
      expect(link.getAttribute('data-next-link')).toBeNull();
    });

    it('renders a plain <a> for /services/<slug> with hash and query', () => {
      render(<AppLink href="/services/managed-detection?tab=pricing#overview">Managed Detection</AppLink>);
      const link = screen.getByRole('link', { name: /managed detection/i });
      expect(link.getAttribute('href')).toBe('/services/managed-detection?tab=pricing#overview');
      expect(link.getAttribute('data-next-link')).toBeNull();
    });

    it('renders NextLink for / (homepage)', () => {
      render(<AppLink href="/">Home</AppLink>);
      const link = screen.getByRole('link', { name: /home/i });
      expect(link.getAttribute('href')).toBe('/');
      expect(link.getAttribute('data-next-link')).toBe('true');
    });

    it('renders NextLink for /services (index page)', () => {
      render(<AppLink href="/services">Services</AppLink>);
      const link = screen.getByRole('link', { name: /services/i });
      expect(link.getAttribute('href')).toBe('/services');
      expect(link.getAttribute('data-next-link')).toBe('true');
    });

    it('renders NextLink for /company', () => {
      render(<AppLink href="/company">Company</AppLink>);
      const link = screen.getByRole('link', { name: /company/i });
      expect(link.getAttribute('href')).toBe('/company');
      expect(link.getAttribute('data-next-link')).toBe('true');
    });
  });
});

describe('Static import & navigation guards (M9-4 ITEM C)', () => {
  const srcDir = path.resolve(__dirname, '..');

  function getAllSourceFiles(dir: string): string[] {
    const files: string[] = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && entry.name !== '.next') {
          files.push(...getAllSourceFiles(fullPath));
        }
      } else if (
        (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
        !entry.name.endsWith('.d.ts')
      ) {
        files.push(fullPath);
      }
    }
    return files;
  }

  const allFiles = getAllSourceFiles(srcDir);

  it('guarantees no source file other than AppLink.tsx imports next/link', () => {
    const appLinkPath = path.resolve(srcDir, 'components', 'AppLink.tsx');
    const violatingFiles: string[] = [];

    const importNextLinkRegex = /from\s+['"]next\/link['"]|import\s*\(\s*['"]next\/link['"]\s*\)/;

    for (const file of allFiles) {
      if (file === appLinkPath) continue;
      // Also exclude test files from this strict source guard
      if (file.includes(path.sep + 'tests' + path.sep) || file.endsWith('.test.ts') || file.endsWith('.test.tsx')) {
        continue;
      }

      const content = fs.readFileSync(file, 'utf8');
      if (importNextLinkRegex.test(content)) {
        violatingFiles.push(path.relative(srcDir, file));
      }
    }

    expect(violatingFiles).toEqual([]);
  });

  it('guarantees no router.push or router.replace is used to navigate to Turnstile routes', () => {
    const routerNavigationRegex = /router\.(?:push|replace)\s*\(/;
    const violatingFiles: string[] = [];

    for (const file of allFiles) {
      if (file.includes(path.sep + 'tests' + path.sep) || file.endsWith('.test.ts') || file.endsWith('.test.tsx')) {
        continue;
      }

      const content = fs.readFileSync(file, 'utf8');
      if (routerNavigationRegex.test(content)) {
        violatingFiles.push(path.relative(srcDir, file));
      }
    }

    // Zero files should use router.push/replace in web source
    expect(violatingFiles).toEqual([]);
  });
});
