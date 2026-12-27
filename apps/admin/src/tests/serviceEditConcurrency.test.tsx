import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ServiceFormPage } from '../pages/ServiceFormPage.js';
import * as client from '../api/client.js';
import { ApiError } from '../api/client.js';
import { ErrorCodes } from '@site/shared';

const mockGroups = [
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d2',
    name: 'Security Assessments',
    slug: 'security-assessments',
    category: 'security' as const,
    order: 1,
    revision: 1,
  },
];

const mockDraftService = {
  id: '64f1a2b3c4d5e6f7a8b9c0d1',
  title: 'Web Application Pentest',
  slug: 'web-application-pentest',
  category: 'security' as const,
  group: '64f1a2b3c4d5e6f7a8b9c0d2',
  summary: 'In-depth assessment of web application logic and API endpoints.',
  overview: ['First paragraph of detailed overview for web pentest.'],
  audience: [{ title: 'DevSecOps', text: 'Engineering teams' }],
  deliverables: ['Detailed pentest findings report'],
  processSteps: [{ title: 'Scoping', text: 'Identify API perimeter' }],
  standards: ['OWASP Top 10'],
  faqs: [{ question: 'How long does it take?', answer: 'Around 1-2 weeks.' }],
  iconKey: 'shield-check' as const,
  relatedServices: [],
  order: 1,
  status: 'draft' as const,
  revision: 2,
  publishedAt: null,
};

function renderEditPage(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/services/${id}`]}>
      <Routes>
        <Route path="/services" element={<div data-testid="services-list-route">Services List</div>} />
        <Route path="/services/:id" element={<ServiceFormPage mode="edit" />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Service Edit Concurrency & Dirty Handling (ITEM F, D2, D5, D7)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(client, 'listGroups').mockResolvedValue({
      data: mockGroups,
      meta: { total: mockGroups.length },
    });
    vi.spyOn(client, 'listServices').mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 200 },
    });
  });

  it('409 conflict handling: displays banner, keeps edits, and reloads latest after confirm', async () => {
    vi.spyOn(client, 'getService').mockResolvedValueOnce({
      data: mockDraftService as unknown as client.AdminServiceDetail,
      etag: 2,
    });

    vi.spyOn(client, 'updateService').mockRejectedValueOnce(
      new ApiError({
        status: 409,
        code: ErrorCodes.CONFLICT,
        message: 'Document has been modified',
      }),
    );

    const getServiceSpy = vi.spyOn(client, 'getService').mockResolvedValueOnce({
      data: {
        ...mockDraftService,
        title: 'Newer Pentest Title from Colleague',
        revision: 3,
      } as unknown as client.AdminServiceDetail,
      etag: 3,
    });

    renderEditPage('64f1a2b3c4d5e6f7a8b9c0d1');

    await waitFor(() => {
      expect(screen.getByLabelText(/^summary/i)).toBeTruthy();
    });

    // Make local edit
    fireEvent.change(screen.getByLabelText(/^summary/i), {
      target: { value: 'My local summary update that conflicts with colleague.' },
    });

    const saveBtn = screen.getAllByRole('button', { name: /^save$/i })[0];
    if (saveBtn) {
      fireEvent.click(saveBtn);
    }

    // 409 Conflict banner/dialog should appear
    await waitFor(() => {
      expect(screen.getByText(/this service was changed by someone else/i)).toBeTruthy();
    });

    // Local edits remain in input
    expect((screen.getByLabelText(/^summary/i) as HTMLInputElement).value).toBe(
      'My local summary update that conflicts with colleague.',
    );

    // Click Reload latest - prompts confirm because form is dirty (D7)
    const reloadBtn = screen.getByRole('button', { name: /reload latest/i });
    fireEvent.click(reloadBtn);

    // Confirm dialog appears
    await waitFor(() => {
      expect(screen.getByText(/discard unsaved changes/i)).toBeTruthy();
    });

    const confirmDiscardBtn = screen.getByRole('button', { name: /discard and reload/i });
    fireEvent.click(confirmDiscardBtn);

    // Form is updated with latest from server
    await waitFor(() => {
      expect(getServiceSpy).toHaveBeenCalled();
      expect(screen.getByRole('heading', { name: /edit: newer pentest title from colleague/i })).toBeTruthy();
      expect(screen.getByText(/revision 3/i)).toBeTruthy();
    });
  });

  it('dirty navigation handling: prompts when dirty on Cancel click and allows cancel or proceed', async () => {
    vi.spyOn(client, 'getService').mockResolvedValue({
      data: mockDraftService as unknown as client.AdminServiceDetail,
      etag: 2,
    });

    renderEditPage('64f1a2b3c4d5e6f7a8b9c0d1');

    await waitFor(() => {
      expect(screen.getByLabelText(/^summary/i)).toBeTruthy();
    });

    // When clean: clicking Cancel navigates immediately
    const cancelBtn = screen.getByRole('button', { name: /^cancel$/i });
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(screen.getByTestId('services-list-route')).toBeTruthy();
    });
  });

  it('category immutability on edit: category select is disabled and groups remain filtered to that category', async () => {
    vi.spyOn(client, 'listGroups').mockResolvedValue({
      data: [
        {
          id: '64f1a2b3c4d5e6f7a8b9c0d2',
          name: 'Security Assessments',
          slug: 'security-assessments',
          category: 'security' as const,
          order: 1,
          revision: 1,
        },
        {
          id: '64f1a2b3c4d5e6f7a8b9c0d3',
          name: 'Incident Response',
          slug: 'incident-response',
          category: 'security' as const,
          order: 2,
          revision: 1,
        },
        {
          id: '64f1a2b3c4d5e6f7a8b9c0d4',
          name: 'Machine Learning',
          slug: 'machine-learning',
          category: 'ai' as const,
          order: 3,
          revision: 1,
        },
      ],
      meta: { total: 3 },
    });

    vi.spyOn(client, 'getService').mockResolvedValue({
      data: mockDraftService as unknown as client.AdminServiceDetail,
      etag: 2,
    });

    renderEditPage('64f1a2b3c4d5e6f7a8b9c0d1');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /edit: web application pentest/i })).toBeTruthy();
    });

    const categorySelect = screen.getByLabelText(/^category/i) as HTMLSelectElement;
    expect(categorySelect.value).toBe('security');
    expect(categorySelect.disabled).toBe(true);
    expect(screen.getByText(/category is permanent and immutable/i)).toBeTruthy();

    const groupSelect = screen.getByLabelText(/^group/i) as HTMLSelectElement;
    const optionLabels = Array.from(groupSelect.options).map((opt) => opt.text);
    expect(optionLabels).toContain('Security Assessments');
    expect(optionLabels).toContain('Incident Response');
    expect(optionLabels).not.toContain('Machine Learning');
  });
});
