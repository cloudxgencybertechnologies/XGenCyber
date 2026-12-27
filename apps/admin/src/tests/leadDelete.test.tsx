import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { LeadDeleteControl } from '../pages/leads/LeadDeleteControl.js';
import { setCachedCsrfToken } from '../api/core.js';
import { ErrorCodes } from '@site/shared';

describe('LeadDeleteControl & Delete Flow (ITEM C, D2)', () => {
  const defaultProps = {
    leadId: '507f1f77bcf86cd799439011',
    leadName: 'Jane Smith',
    revision: 2,
    backUrl: '/leads?status=new',
    expiresAt: '2026-11-15T00:00:00.000Z',
    announce: vi.fn(),
    onLeadReload: vi.fn(),
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    setCachedCsrfToken('mock-csrf-token');
  });

  it('renders danger delete button and retention notice', () => {
    render(
      <MemoryRouter>
        <LeadDeleteControl {...defaultProps} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: /delete lead/i })).toBeTruthy();
    expect(screen.getByText(/data retention policy/i)).toBeTruthy();
  });

  it('opens confirm dialog with lead name and warning, and cancel does not call delete', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy;

    render(
      <MemoryRouter>
        <LeadDeleteControl {...defaultProps} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /delete lead/i }));

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(
      screen.getByText(/this permanently deletes the lead and its notes\. this cannot be undone\./i),
    ).toBeTruthy();
    expect(screen.getByText(/Jane Smith/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('confirms delete with current revision and navigates on 200', async () => {
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedHeaders: Record<string, string> = {};

    globalThis.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      capturedUrl = url;
      capturedMethod = init?.method ?? 'GET';
      capturedHeaders = (init?.headers as Record<string, string>) ?? {};
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const announceSpy = vi.fn();

    render(
      <MemoryRouter initialEntries={['/leads/507f1f77bcf86cd799439011']}>
        <Routes>
          <Route
            path="/leads/507f1f77bcf86cd799439011"
            element={<LeadDeleteControl {...defaultProps} announce={announceSpy} />}
          />
          <Route path="/leads" element={<div>Leads List Target</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /delete lead/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => {
      expect(capturedUrl).toBe('/api/v1/admin/leads/507f1f77bcf86cd799439011');
      expect(capturedMethod).toBe('DELETE');
      expect(capturedHeaders['If-Match']).toBe('"2"');
      expect(announceSpy).toHaveBeenCalledWith('Lead permanently deleted');
      expect(screen.getByText('Leads List Target')).toBeTruthy();
    });
  });

  it('handles 409 conflict with Reload latest and Keep options', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: ErrorCodes.CONFLICT,
            message: 'Document revision mismatch',
          },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter>
        <LeadDeleteControl {...defaultProps} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /delete lead/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => {
      expect(screen.getByText(/this lead was changed by someone else/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /reload latest/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /keep/i })).toBeTruthy();
    });
  });

  it('handles 404 not found error', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: ErrorCodes.NOT_FOUND,
            message: 'Lead not found',
          },
        }),
        { status: 404, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter>
        <LeadDeleteControl {...defaultProps} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /delete lead/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

      await waitFor(() => {
        expect(screen.getByText(/this lead no longer exists/i)).toBeTruthy();
        expect(screen.getByRole('link', { name: /back to leads/i })).toBeTruthy();
      });
    });

    it('handles 428 precondition required error', async () => {
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        return new Response(
          JSON.stringify({
            error: {
              code: ErrorCodes.PRECONDITION_REQUIRED,
              message: 'If-Match header is required',
            },
          }),
          { status: 428, headers: { 'Content-Type': 'application/json' } },
        );
      });

      render(
        <MemoryRouter>
          <LeadDeleteControl {...defaultProps} />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole('button', { name: /delete lead/i }));
      fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

      await waitFor(() => {
        expect(screen.getByText(/revision precondition required\. please reload\./i)).toBeTruthy();
      });
    });

    it('handles 429 rate limit with seconds in message', async () => {
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        return new Response(
          JSON.stringify({
            error: {
              code: ErrorCodes.RATE_LIMITED,
              message: 'Rate limit exceeded.',
            },
          }),
          { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '30' } },
        );
      });

      render(
        <MemoryRouter>
          <LeadDeleteControl {...defaultProps} />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole('button', { name: /delete lead/i }));
      fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

      await waitFor(() => {
        expect(screen.getByText('Too many requests. Try again in 30 seconds.')).toBeTruthy();
      });
    });

    it('uses updated revision after lead data is updated', async () => {
      let capturedHeaders: Record<string, string> = {};

      globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        capturedHeaders = (init?.headers as Record<string, string>) ?? {};
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });

      const { rerender } = render(
        <MemoryRouter>
          <LeadDeleteControl {...defaultProps} revision={2} />
        </MemoryRouter>,
      );

      rerender(
        <MemoryRouter>
          <LeadDeleteControl {...defaultProps} revision={3} />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole('button', { name: /delete lead/i }));
      fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

      await waitFor(() => {
        expect(capturedHeaders['If-Match']).toBe('"3"');
      });
    });
  });
