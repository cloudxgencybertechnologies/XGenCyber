import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { LeadExportButton } from '../pages/leads/LeadExportButton.js';
import { setCachedCsrfToken } from '../api/core.js';
import { ErrorCodes } from '@site/shared';

describe('LeadExportButton & Export Flow (ITEM D, D3)', () => {
  const defaultQuery = {
    status: 'new' as const,
    interestCategory: 'security' as const,
    q: 'consultation',
    from: new Date('2026-10-01T00:00:00.000Z'),
    to: new Date('2026-10-17T23:59:59.999Z'),
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    setCachedCsrfToken('mock-csrf-token');
  });

  it('renders Export CSV button and rate limit notice', () => {
    render(<LeadExportButton query={defaultQuery} announce={vi.fn()} />);

    expect(screen.getByRole('button', { name: /export csv/i })).toBeTruthy();
    expect(
      screen.getByText(/exports up to 10,000 leads matching the current filters\. limited to 5 exports per 10 minutes\./i),
    ).toBeTruthy();
  });

  it('handles successful export with object URL creation, anchor click, and revocation', async () => {
    let capturedUrl = '';
    const csvContent = '\uFEFFid,name\r\n123,Alice\r\n';

    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      capturedUrl = url;
      return new Response(new Blob([csvContent], { type: 'text/csv' }), {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="custom-leads.csv"',
        },
      });
    });

    const createObjectURLSpy = vi.fn().mockReturnValue('blob:mock-url');
    const revokeObjectURLSpy = vi.fn();
    globalThis.URL.createObjectURL = createObjectURLSpy;
    globalThis.URL.revokeObjectURL = revokeObjectURLSpy;

    const announceSpy = vi.fn();

    render(<LeadExportButton query={defaultQuery} announce={announceSpy} />);

    const exportBtn = screen.getByRole('button', { name: /export csv/i });
    fireEvent.click(exportBtn);

    expect(announceSpy).toHaveBeenCalledWith('Export started');

    await waitFor(() => {
      expect(capturedUrl).toContain('/api/v1/admin/leads/export.csv?');
      expect(capturedUrl).toContain('status=new');
      expect(capturedUrl).toContain('interestCategory=security');
      expect(capturedUrl).toContain('to=2026-10-17T23%3A59%3A59.999Z');
      expect(capturedUrl).not.toContain('page=');
      expect(capturedUrl).not.toContain('limit=');

      expect(createObjectURLSpy).toHaveBeenCalled();
      expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-url');
      expect(announceSpy).toHaveBeenCalledWith('Export finished');
    });
  });

  it('handles 429 error with retryAfterSeconds', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: ErrorCodes.RATE_LIMITED,
            message: 'Too many export requests from this IP.',
          },
        }),
        {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            'Retry-After': '45',
          },
        },
      );
    });

    render(<LeadExportButton query={defaultQuery} announce={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /export csv/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Too many exports. Try again in 45 seconds.'),
      ).toBeTruthy();
    });
  });

  it('handles 429 error without retryAfterSeconds', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: ErrorCodes.RATE_LIMITED,
            message: 'Too many export requests.',
          },
        }),
        {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );
    });

    render(<LeadExportButton query={defaultQuery} announce={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /export csv/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Too many exports. Please wait a few minutes.'),
      ).toBeTruthy();
    });
  });

  it('handles 400 validation error with server message', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid export filter parameters',
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(<LeadExportButton query={defaultQuery} announce={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /export csv/i }));

    await waitFor(() => {
      expect(screen.getByText('Invalid export filter parameters')).toBeTruthy();
    });
  });

  it('handles network error with generic message', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network disconnected'));

    render(<LeadExportButton query={defaultQuery} announce={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /export csv/i }));

    await waitFor(() => {
      expect(screen.getByText('Network error. Failed to export leads.')).toBeTruthy();
    });
  });
});
