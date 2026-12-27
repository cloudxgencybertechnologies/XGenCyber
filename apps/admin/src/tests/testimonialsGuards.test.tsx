import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { TestimonialsPage } from '../pages/TestimonialsPage.js';
import type { AdminTestimonial } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Admin Testimonials UI Guards & Workflows (M12-6)', () => {
  const originalFetch = globalThis.fetch;
  const originalConfirm = window.confirm;

  const mockItem: AdminTestimonial = {
    id: '507f1f77bcf86cd799439033',
    quote: 'Antigravity delivered exceptional adversary emulation across all clusters.',
    authorName: 'Taylor Morgan',
    authorRole: 'Head of Infrastructure',
    organization: 'Fintech Corp',
    anonymous: false,
    relatedServiceSlug: null,
    permissionConfirmed: false,
    permissionNote: null,
    featured: false,
    sortOrder: 0,
    status: 'draft',
    publishedAt: null,
    createdAt: new Date('2026-10-20T10:00:00.000Z'),
    updatedAt: new Date('2026-10-20T10:00:00.000Z'),
  };

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    window.confirm = originalConfirm;
  });

  const renderPage = () => {
    return render(
      <MemoryRouter initialEntries={['/testimonials']}>
        <Routes>
          <Route path="/testimonials" element={<TestimonialsPage />} />
        </Routes>
      </MemoryRouter>,
    );
  };

  it('disables publish button in table when permission is not confirmed', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/testimonials')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [mockItem], total: 1 }), { status: 200 }));
      }
      if (url.includes('/api/v1/admin/services')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 100 } }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [], total: 0 }), { status: 200 }));
    });

    renderPage();
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Client Testimonials' })).toBeDefined());

    const publishBtn = screen.getByRole('button', { name: 'Publish' }) as HTMLButtonElement;
    expect(publishBtn.disabled).toBe(true);
    expect(screen.getByText('Missing')).toBeDefined();
  });

  it('anonymous preview hides author name in live preview card', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/services')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 100 } }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [], total: 0 }), { status: 200 }));
    });

    renderPage();
    await waitFor(() => expect(screen.getByText('New Testimonial')).toBeDefined());
    fireEvent.click(screen.getByText('New Testimonial'));

    fireEvent.change(screen.getByLabelText(/Quote/i), { target: { value: 'Valid quote with plenty of text for length.' } });
    fireEvent.change(screen.getByLabelText(/Author Name/i), { target: { value: 'Secret Executive' } });
    expect(screen.getByText('Secret Executive')).toBeDefined();

    fireEvent.click(screen.getByLabelText(/Publish Anonymously/i));
    expect(screen.queryByText('Secret Executive')).toBeNull();
  });

  it('displays error message when featured limit is exceeded on save', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/api/v1/admin/testimonials') && init?.method === 'POST') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: {
                code: 'VALIDATION_ERROR',
                message: 'Cannot have more than 3 featured published testimonials at once.',
              },
            }),
            { status: 400 },
          ),
        );
      }
      if (url.includes('/api/v1/admin/services')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 100 } }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [], total: 0 }), { status: 200 }));
    });

    renderPage();
    await waitFor(() => expect(screen.getByText('New Testimonial')).toBeDefined());
    fireEvent.click(screen.getByText('New Testimonial'));

    fireEvent.change(screen.getByLabelText(/Quote/i), { target: { value: 'Valid quote praising cybersecurity excellence.' } });
    fireEvent.change(screen.getByLabelText(/Author Name/i), { target: { value: 'Sarah Connor' } });
    fireEvent.change(screen.getByLabelText(/Author Role/i), { target: { value: 'CISO' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Testimonial' }));

    await waitFor(() => {
      expect(screen.getByText(/Cannot have more than 3 featured published testimonials/)).toBeDefined();
    });
  });

  it('delete action prompts confirm dialog and deletes testimonial', async () => {
    let deleteCalled = false;

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        deleteCalled = true;
        return Promise.resolve(new Response(JSON.stringify({ success: true }), { status: 200 }));
      }
      if (url.includes('/api/v1/admin/testimonials')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [mockItem], total: 1 }), { status: 200 }));
      }
      if (url.includes('/api/v1/admin/services')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 100 } }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [], total: 0 }), { status: 200 }));
    });

    renderPage();
    await waitFor(() => expect(screen.getByRole('button', { name: /Delete testimonial/i })).toBeDefined());

    fireEvent.click(screen.getByRole('button', { name: /Delete testimonial/i }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Delete Testimonial' })).toBeDefined());

    const confirmBtn = screen.getByRole('button', { name: 'Delete' });
    fireEvent.click(confirmBtn);

    await waitFor(() => expect(deleteCalled).toBe(true));
  });

  it('unsaved-changes guard prompts confirm when closing modal with unsaved edits', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/services')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 100 } }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [], total: 0 }), { status: 200 }));
    });

    const confirmSpy = vi.fn().mockReturnValue(false);
    window.confirm = confirmSpy;

    renderPage();
    await waitFor(() => expect(screen.getByText('New Testimonial')).toBeDefined());
    fireEvent.click(screen.getByText('New Testimonial'));

    fireEvent.change(screen.getByLabelText(/Quote/i), { target: { value: 'Edits that are unsaved.' } });

    // Click Cancel
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(confirmSpy).toHaveBeenCalledWith('You have unsaved changes. Discard them?');
    // Since confirm returned false, modal stays open
    expect(screen.getByRole('heading', { level: 2, name: 'New Testimonial' })).toBeDefined();

    // Confirm true closes modal
    confirmSpy.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('heading', { level: 2, name: 'New Testimonial' })).toBeNull();
  });
});

