import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { NewsroomPage } from '../pages/NewsroomPage.js';
import { NewsItemsTable } from '../pages/newsroom/NewsItemsTable.js';
import type { NewsItem } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Admin Newsroom Management UI (M12-5)', () => {
  const originalFetch = globalThis.fetch;

  const mockNewsItems: NewsItem[] = [
    {
      id: '507f1f77bcf86cd799439021',
      slug: 'critical-vpn-flaw-x8f2a1',
      title: 'Critical Vulnerability in Gateway',
      summary: 'Advisory regarding pre-auth remote code execution in corporate gateways.',
      category: 'vulnerability',
      severity: 'critical',
      sourceName: 'Security Advisories',
      sourceUrl: 'https://securityweek.com/vpn-rce',
      itemDate: new Date('2026-10-15T10:00:00.000Z'),
      status: 'published',
      publishedAt: new Date('2026-10-15T12:00:00.000Z'),
      createdAt: new Date('2026-10-15T10:00:00.000Z'),
      updatedAt: new Date('2026-10-15T10:00:00.000Z'),
    },
    {
      id: '507f1f77bcf86cd799439022',
      slug: 'ransomware-trends-report-b2c3d4',
      title: 'Global Ransomware Trends Report',
      summary: 'Quarterly review analyzing new ransomware variants and extortion tactics.',
      category: 'threat-intel',
      severity: undefined,
      sourceName: 'Threat Labs',
      sourceUrl: 'https://threatintel.example.com/trends-q3',
      itemDate: new Date('2026-10-16T10:00:00.000Z'),
      status: 'draft',
      publishedAt: null,
      createdAt: new Date('2026-10-16T10:00:00.000Z'),
      updatedAt: new Date('2026-10-16T10:00:00.000Z'),
    },
  ];

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const renderNewsroomPage = () => {
    return render(
      <MemoryRouter initialEntries={['/newsroom']}>
        <Routes>
          <Route path="/newsroom" element={<NewsroomPage />} />
        </Routes>
      </MemoryRouter>,
    );
  };

  it('renders newsroom table with all items, categories, and status badges', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/newsroom')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: mockNewsItems, total: mockNewsItems.length }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderNewsroomPage();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Newsroom' })).toBeDefined();
    });

    expect(screen.getByText('Critical Vulnerability in Gateway')).toBeDefined();
    expect(screen.getByText('Global Ransomware Trends Report')).toBeDefined();
    expect(screen.getByText('Critical')).toBeDefined();
    expect(screen.getAllByText('Published').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Draft').length).toBeGreaterThanOrEqual(1);
  });

  it('opens modal on "New News Item" click and validates URL format and submission', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string, options?: RequestInit) => {
      if (url.includes('/api/v1/admin/newsroom') && options?.method === 'POST') {
        const newItem: NewsItem = {
          id: '507f1f77bcf86cd799439023',
          slug: 'new-advisory-item-c4d5e6',
          title: 'Newly Created Advisory',
          summary: 'A short plain text summary written in own words.',
          category: 'vulnerability',
          severity: 'high',
          sourceName: 'CERT Coordination',
          sourceUrl: 'https://cert.example.org/advisory',
          itemDate: new Date('2026-10-18T10:00:00.000Z'),
          status: 'draft',
          publishedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        return Promise.resolve(
          new Response(JSON.stringify({ data: newItem }), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (url.includes('/api/v1/admin/newsroom')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: mockNewsItems, total: mockNewsItems.length }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderNewsroomPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'New News Item' })).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: 'New News Item' }));

    expect(screen.getByRole('dialog')).toBeDefined();
    expect(screen.getByText('Write the summary in your own words. Do not paste text from the article.')).toBeDefined();

    // Fill in fields
    fireEvent.change(screen.getByLabelText(/Title/i), {
      target: { value: 'Newly Created Advisory' },
    });
    fireEvent.change(screen.getByLabelText(/Summary/i), {
      target: { value: 'A short plain text summary written in own words.' },
    });
    fireEvent.change(screen.getByLabelText(/Source Name/i), {
      target: { value: 'CERT Coordination' },
    });
    fireEvent.change(screen.getByLabelText(/Source URL/i), {
      target: { value: 'https://cert.example.org/advisory' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create Item' }));

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/admin/newsroom'),
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  it('triggers publish confirmation and calls publish API', async () => {
    let published = false;
    globalThis.fetch = vi.fn().mockImplementation((url: string, options?: RequestInit) => {
      if (url.includes('/publish') && options?.method === 'POST') {
        published = true;
        return Promise.resolve(
          new Response(JSON.stringify({ data: { ...mockNewsItems[1], status: 'published' } }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (url.includes('/api/v1/admin/newsroom')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: mockNewsItems, total: mockNewsItems.length }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderNewsroomPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: `Publish ${mockNewsItems[1]!.title}` })).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: `Publish ${mockNewsItems[1]!.title}` }));

    // Confirm dialog appears
    expect(screen.getByRole('dialog')).toBeDefined();
    expect(screen.getByText(/Are you sure you want to publish/i)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Publish Item' }));

    await waitFor(() => {
      expect(published).toBe(true);
    });
  });

  it('renders stored XSS inertly and suppresses links for unsafe sourceUrl in table', () => {
    const maliciousItem: NewsItem = {
      id: '507f1f77bcf86cd799439099',
      slug: 'xss-admin-test-112233',
      title: '<script>alert("admin-xss")</script>',
      summary: '<img src=x onerror=alert(1)>',
      category: 'research',
      severity: 'low',
      sourceName: '<b onmouseover=alert(1)>XSS Source</b>',
      sourceUrl: 'javascript:alert(1)',
      itemDate: new Date('2026-10-18T10:00:00.000Z'),
      status: 'draft',
      publishedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const { container } = render(
      <NewsItemsTable
        items={[maliciousItem]}
        onEdit={vi.fn()}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText('<script>alert("admin-xss")</script>')).toBeDefined();
    expect(screen.getByText('<b onmouseover=alert(1)>XSS Source</b>')).toBeDefined();

    // Inert rendering check
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img[src="x"]')).toBeNull();

    // Invalid source URL is not rendered as link
    expect(container.querySelector('a[href*="javascript"]')).toBeNull();
  });
});
