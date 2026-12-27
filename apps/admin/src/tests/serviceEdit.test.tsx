import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ServiceFormPage } from '../pages/ServiceFormPage.js';
import * as client from '../api/client.js';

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

const mockPublishedService = {
  ...mockDraftService,
  status: 'published' as const,
  publishedAt: new Date('2026-01-01T00:00:00.000Z'),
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

describe('Service Edit Route, Concurrency & Dirty Handling (ITEM F, D2, D5, D7)', () => {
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

  it('shows Not found state immediately when route id is not a valid ObjectId', async () => {
    renderEditPage('invalid-id-format');

    await waitFor(() => {
      expect(screen.getByText(/service not found/i)).toBeTruthy();
      expect(screen.getByText(/requested service identifier is invalid/i)).toBeTruthy();
    });
  });

  it('loads draft service by ID, renders fields with revision and unlocked slug', async () => {
    vi.spyOn(client, 'getService').mockResolvedValue({
      data: mockDraftService as unknown as client.AdminServiceDetail,
      etag: 2,
    });

    renderEditPage('64f1a2b3c4d5e6f7a8b9c0d1');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /edit: web application pentest/i })).toBeTruthy();
    });

    expect(screen.getByText(/revision 2/i)).toBeTruthy();

    const slugInput = screen.getByLabelText(/^slug/i) as HTMLInputElement;
    expect(slugInput.value).toBe('web-application-pentest');
    expect(slugInput.readOnly).toBe(false);
    expect(slugInput.disabled).toBe(false);
  });

  it('published service locks slug as read-only with explanatory message', async () => {
    vi.spyOn(client, 'getService').mockResolvedValue({
      data: mockPublishedService as unknown as client.AdminServiceDetail,
      etag: 2,
    });

    renderEditPage('64f1a2b3c4d5e6f7a8b9c0d1');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /edit: web application pentest/i })).toBeTruthy();
    });

    const slugInput = screen.getByLabelText(/^slug/i) as HTMLInputElement;
    expect(slugInput.disabled).toBe(true);
    expect(screen.getByText(/slug cannot be changed once service has been published/i)).toBeTruthy();
  });

  it('edit happy path: sends PATCH with revision and If-Match and updates revision', async () => {
    vi.spyOn(client, 'getService').mockResolvedValue({
      data: mockDraftService as unknown as client.AdminServiceDetail,
      etag: 2,
    });

    const updateServiceSpy = vi.spyOn(client, 'updateService').mockResolvedValue({
      data: { ...mockDraftService, summary: 'Updated summary evaluation text for web application.', revision: 3 } as unknown as client.AdminServiceDetail,
      revision: 3,
      etag: 3,
    });

    renderEditPage('64f1a2b3c4d5e6f7a8b9c0d1');

    await waitFor(() => {
      expect(screen.getByLabelText(/^summary/i)).toBeTruthy();
    });

    const summaryInput = screen.getByLabelText(/^summary/i);
    fireEvent.change(summaryInput, {
      target: { value: 'Updated summary evaluation text for web application.' },
    });

    const saveBtn = screen.getAllByRole('button', { name: /^save$/i })[0];
    expect(saveBtn).toBeDefined();
    if (saveBtn) {
      fireEvent.click(saveBtn);
    }

    await waitFor(() => {
      expect(updateServiceSpy).toHaveBeenCalledTimes(1);
    });

    expect(updateServiceSpy).toHaveBeenCalledWith(
      '64f1a2b3c4d5e6f7a8b9c0d1',
      2,
      expect.objectContaining({
        summary: 'Updated summary evaluation text for web application.',
      }),
    );

    // Displays success message and updates revision display
    await waitFor(() => {
      expect(screen.getByText(/service saved successfully/i)).toBeTruthy();
      expect(screen.getByText(/revision 3/i)).toBeTruthy();
    });
  });
});
