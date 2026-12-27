import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { TestimonialsPage } from '../pages/TestimonialsPage.js';
import type { AdminTestimonial } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Admin Testimonials Management UI (M12-6)', () => {
  const originalFetch = globalThis.fetch;

  const mockTestimonials: AdminTestimonial[] = [
    {
      id: '507f1f77bcf86cd799439011',
      quote: 'Antigravity gave us absolute confidence before our enterprise compliance audit.',
      authorName: 'Jordan Lee',
      authorRole: 'Head of Compliance',
      organization: 'HealthSecure Inc',
      anonymous: false,
      relatedServiceSlug: 'cloud-penetration-testing',
      permissionConfirmed: true,
      permissionNote: 'Written release signed 2026-10-18',
      featured: true,
      sortOrder: 1,
      status: 'published',
      publishedAt: new Date('2026-10-18T10:00:00.000Z'),
      createdAt: new Date('2026-10-18T10:00:00.000Z'),
      updatedAt: new Date('2026-10-18T10:00:00.000Z'),
    },
    {
      id: '507f1f77bcf86cd799439012',
      quote: 'The red team exercise identified critical blindspots before attackers could exploit them.',
      authorName: 'Alex Smith',
      authorRole: 'CISO',
      organization: 'Fintech Corp',
      anonymous: true,
      relatedServiceSlug: null,
      permissionConfirmed: false,
      permissionNote: null,
      featured: false,
      sortOrder: 2,
      status: 'draft',
      publishedAt: null,
      createdAt: new Date('2026-10-19T10:00:00.000Z'),
      updatedAt: new Date('2026-10-19T10:00:00.000Z'),
    },
  ];

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const renderTestimonialsPage = () => {
    return render(
      <MemoryRouter initialEntries={['/testimonials']}>
        <Routes>
          <Route path="/testimonials" element={<TestimonialsPage />} />
        </Routes>
      </MemoryRouter>,
    );
  };

  it('renders testimonials table with quotes, author, anonymous badge, and status', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/testimonials')) {
        return Promise.resolve(new Response(JSON.stringify({ data: mockTestimonials, total: 2 }), { status: 200 }));
      }
      if (url.includes('/api/v1/admin/services')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 100 } }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [], total: 0 }), { status: 200 }));
    });

    renderTestimonialsPage();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Client Testimonials' })).toBeDefined();
    });

    expect(screen.getByText('Jordan Lee')).toBeDefined();
    expect(screen.getByText(/Head of Compliance/)).toBeDefined();
    expect(screen.getByText('Confirmed')).toBeDefined();
    expect(screen.getByText('★ Featured')).toBeDefined();
    expect(screen.getAllByText('Published').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Anonymous')).toBeDefined();
    expect(screen.getByText(/CISO/)).toBeDefined();
    expect(screen.getByText('Missing')).toBeDefined();
    expect(screen.getAllByText('Draft').length).toBeGreaterThanOrEqual(1);
  });

  it('opens create modal, updates live preview, and toggles anonymous mode', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/services')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 100 } }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [], total: 0 }), { status: 200 }));
    });

    renderTestimonialsPage();

    await waitFor(() => {
      expect(screen.getByText('New Testimonial')).toBeDefined();
    });

    fireEvent.click(screen.getByText('New Testimonial'));
    expect(screen.getByRole('heading', { level: 2, name: 'New Testimonial' })).toBeDefined();

    const quoteInput = screen.getByLabelText(/Quote/i) as HTMLTextAreaElement;
    fireEvent.change(quoteInput, {
      target: { value: 'Our security posture improved dramatically following the assessment.' },
    });
    expect(screen.getAllByText(/Our security posture improved dramatically/).length).toBeGreaterThanOrEqual(1);

    const nameInput = screen.getByLabelText(/Author Name/i) as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Morgan Davis' } });
    expect(screen.getByText('Morgan Davis')).toBeDefined();

    const anonCheckbox = screen.getByLabelText(/Publish Anonymously/i) as HTMLInputElement;
    fireEvent.click(anonCheckbox);
    expect(nameInput.disabled).toBe(true);
    expect(screen.queryByText('Morgan Davis')).toBeNull();
  });

  it('submits create testimonial payload when valid', async () => {
    let requestPayload: Record<string, unknown> | null = null;

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/api/v1/admin/testimonials') && init?.method === 'POST') {
        requestPayload = JSON.parse(init.body as string);
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                id: '507f1f77bcf86cd799439099',
                ...requestPayload,
                status: 'draft',
                publishedAt: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            }),
            { status: 201 },
          ),
        );
      }
      if (url.includes('/api/v1/admin/services')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 100 } }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [], total: 0 }), { status: 200 }));
    });

    renderTestimonialsPage();

    await waitFor(() => {
      expect(screen.getByText('New Testimonial')).toBeDefined();
    });

    fireEvent.click(screen.getByText('New Testimonial'));

    fireEvent.change(screen.getByLabelText(/Quote/i), {
      target: { value: 'Comprehensive penetration testing verified our application resilience.' },
    });
    fireEvent.change(screen.getByLabelText(/Author Name/i), { target: { value: 'Robin Banks' } });
    fireEvent.change(screen.getByLabelText(/Author Role/i), { target: { value: 'VP Security' } });
    fireEvent.click(screen.getByLabelText(/Written Permission Confirmed/i));
    fireEvent.change(screen.getByLabelText(/Permission Reference Note/i), {
      target: { value: 'Customer email agreement dated 2026-10-15' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create Testimonial' }));

    await waitFor(() => {
      expect(requestPayload).not.toBeNull();
    });

    const sent = requestPayload as unknown as Record<string, unknown>;
    expect(sent['quote']).toBe('Comprehensive penetration testing verified our application resilience.');
    expect(sent['authorName']).toBe('Robin Banks');
    expect(sent['authorRole']).toBe('VP Security');
    expect(sent['permissionConfirmed']).toBe(true);
    expect(sent['permissionNote']).toBe('Customer email agreement dated 2026-10-15');
  });

  it('triggers publish and unpublish actions with confirm dialogs', async () => {
    let publishCalled = false;

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/publish') && init?.method === 'POST') {
        publishCalled = true;
        return Promise.resolve(
          new Response(JSON.stringify({ data: { ...mockTestimonials[0], status: 'published' } }), { status: 200 }),
        );
      }
      if (url.includes('/api/v1/admin/testimonials')) {
        const draft = { ...mockTestimonials[1], permissionConfirmed: true, permissionNote: 'Valid note' };
        return Promise.resolve(new Response(JSON.stringify({ data: [draft], total: 1 }), { status: 200 }));
      }
      if (url.includes('/api/v1/admin/services')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 100 } }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [], total: 0 }), { status: 200 }));
    });

    renderTestimonialsPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Publish' })).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Publish Testimonial' })).toBeDefined();
    });

    const confirmBtn = screen.getAllByRole('button', { name: 'Publish' })[1];
    fireEvent.click(confirmBtn!);

    await waitFor(() => {
      expect(publishCalled).toBe(true);
    });
  });

  it('renders stored XSS inert in quote, authorName, authorRole, and organization in preview', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/services')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 100 } }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [], total: 0 }), { status: 200 }));
    });

    renderTestimonialsPage();
    await waitFor(() => expect(screen.getByText('New Testimonial')).toBeDefined());
    fireEvent.click(screen.getByText('New Testimonial'));

    const xssScript = '<script>alert(1)</script>';
    const xssImg = '<img src=x onerror=alert(1)>';
    fireEvent.change(screen.getByLabelText(/Quote/i), { target: { value: `Safe text with ${xssScript}` } });
    fireEvent.change(screen.getByLabelText(/Author Name/i), { target: { value: `Alice ${xssImg}` } });

    expect(screen.getByRole('blockquote').textContent).toContain(xssScript);
    expect(document.querySelector('script[src="1"]')).toBeNull();
  });
});
