import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ErrorCodes } from '@site/shared';
import { ServiceFormPage } from '../pages/ServiceFormPage.js';
import * as client from '../api/client.js';
import { ApiError } from '../api/client.js';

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
  title: 'Cloud Penetration Testing',
  slug: 'cloud-penetration-testing',
  category: 'security' as const,
  group: '64f1a2b3c4d5e6f7a8b9c0d2',
  summary: 'In-depth assessment of cloud environments and IAM configurations.',
  overview: ['First paragraph of detailed overview for cloud pentest.'],
  audience: [],
  deliverables: [],
  processSteps: [],
  standards: [],
  faqs: [],
  iconKey: 'cloud' as const,
  relatedServices: [],
  order: 1,
  status: 'draft' as const,
  revision: 2,
  publishedAt: null,
};

const mockPublishedService = {
  ...mockDraftService,
  revision: 3,
  status: 'published' as const,
  publishedAt: new Date('2026-01-01T00:00:00.000Z'),
};

function renderServicePage(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/services/${id}`]}>
      <Routes>
        <Route path="/services" element={<div>Services List</div>} />
        <Route path="/services/:id" element={<ServiceFormPage mode="edit" />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Service Publish / Unpublish Flow & Revalidation (ITEM G, D8)', () => {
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

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('save then publish order: dirty form saves first, then publishes with new revision', async () => {
    vi.spyOn(client, 'getService')
      .mockResolvedValueOnce({
        data: mockDraftService as unknown as client.AdminServiceDetail,
        etag: 2,
      })
      .mockResolvedValueOnce({
        data: { ...mockDraftService, summary: 'Updated summary before publishing service now.', revision: 3 } as unknown as client.AdminServiceDetail,
        etag: 3,
      });

    const callOrder: string[] = [];
    const updateSpy = vi.spyOn(client, 'updateService').mockImplementation(async () => {
      callOrder.push('update');
      return {
        data: { ...mockDraftService, summary: 'Updated summary before publishing service now.', revision: 3 } as unknown as client.AdminServiceDetail,
        revision: 3,
        etag: 3,
      };
    });

    const publishSpy = vi.spyOn(client, 'publishService').mockImplementation(async () => {
      callOrder.push('publish');
      return {
        data: { ...mockDraftService, status: 'published', revision: 4 } as unknown as client.AdminServiceDetail,
        revision: 4,
        etag: 4,
      };
    });

    renderServicePage('64f1a2b3c4d5e6f7a8b9c0d1');

    await waitFor(() => {
      expect(screen.getByLabelText(/^summary/i)).toBeTruthy();
    });

    // Make edit so form is dirty
    fireEvent.change(screen.getByLabelText(/^summary/i), {
      target: { value: 'Updated summary before publishing service now.' },
    });

    const publishBtn = screen.getByRole('button', { name: /^publish$/i });
    fireEvent.click(publishBtn);

    await waitFor(() => {
      expect(publishSpy).toHaveBeenCalledTimes(1);
    });

    expect(callOrder).toEqual(['update', 'publish']);
    expect(updateSpy).toHaveBeenCalledWith('64f1a2b3c4d5e6f7a8b9c0d1', 2, expect.any(Object));
    expect(publishSpy).toHaveBeenCalledWith('64f1a2b3c4d5e6f7a8b9c0d1', 3);
  });

  it('clean form publishes directly without calling updateService', async () => {
    vi.spyOn(client, 'getService').mockResolvedValue({
      data: mockDraftService as unknown as client.AdminServiceDetail,
      etag: 2,
    });

    const updateSpy = vi.spyOn(client, 'updateService');
    const publishSpy = vi.spyOn(client, 'publishService').mockResolvedValue({
      data: { ...mockDraftService, status: 'published', revision: 3 } as unknown as client.AdminServiceDetail,
      revision: 3,
      etag: 3,
    });

    renderServicePage('64f1a2b3c4d5e6f7a8b9c0d1');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^publish$/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /^publish$/i }));

    await waitFor(() => {
      expect(publishSpy).toHaveBeenCalledTimes(1);
    });

    expect(updateSpy).not.toHaveBeenCalled();
    expect(publishSpy).toHaveBeenCalledWith('64f1a2b3c4d5e6f7a8b9c0d1', 2);
  });

  it('displays missing-fields list when publish rejects with 400 readiness error', async () => {
    vi.spyOn(client, 'getService').mockResolvedValue({
      data: mockDraftService as unknown as client.AdminServiceDetail,
      etag: 2,
    });

    vi.spyOn(client, 'publishService').mockRejectedValueOnce(
      new ApiError({
        status: 400,
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Service content is not ready for publishing',
        details: {
          _errors: [],
          summary: { _errors: ['String must contain at least 20 character(s)'] },
          overview: { _errors: ['Publishing requires at least one overview paragraph'] },
        },
      }),
    );

    renderServicePage('64f1a2b3c4d5e6f7a8b9c0d1');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^publish$/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /^publish$/i }));

    await waitFor(() => {
      expect(screen.getByText(/publishing requirements not met/i)).toBeTruthy();
    });

    expect(screen.getByText(/summary: string must contain at least 20 character\(s\)/i)).toBeTruthy();
    expect(screen.getByText(/overview: publishing requires at least one overview paragraph/i)).toBeTruthy();
  });

  it('unpublishes service and switches to draft status badge and publish button', async () => {
    vi.spyOn(client, 'getService').mockResolvedValue({
      data: mockPublishedService as unknown as client.AdminServiceDetail,
      etag: 3,
    });

    const unpublishSpy = vi.spyOn(client, 'unpublishService').mockResolvedValue({
      data: { ...mockPublishedService, status: 'draft', revision: 4 } as unknown as client.AdminServiceDetail,
      revision: 4,
      etag: 4,
    });

    renderServicePage('64f1a2b3c4d5e6f7a8b9c0d1');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^unpublish$/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /^unpublish$/i }));

    await waitFor(() => {
      expect(unpublishSpy).toHaveBeenCalledWith('64f1a2b3c4d5e6f7a8b9c0d1', 3);
    });

    await waitFor(() => {
      expect(screen.getByText(/service unpublished and reverted to draft/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /^publish$/i })).toBeTruthy();
    });
  });

  it('renders View on public site link only when published and VITE_PUBLIC_SITE_URL is set', async () => {
    vi.stubEnv('VITE_PUBLIC_SITE_URL', 'http://localhost:3000');

    vi.spyOn(client, 'getService').mockResolvedValue({
      data: mockPublishedService as unknown as client.AdminServiceDetail,
      etag: 3,
    });

    renderServicePage('64f1a2b3c4d5e6f7a8b9c0d1');

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /view on public site/i })).toBeTruthy();
    });

    const link = screen.getByRole('link', { name: /view on public site/i }) as HTMLAnchorElement;
    expect(link.href).toBe('http://localhost:3000/services/cloud-penetration-testing');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
  });

  it('hides View on public site link when VITE_PUBLIC_SITE_URL is absent', async () => {
    vi.stubEnv('VITE_PUBLIC_SITE_URL', '');

    vi.spyOn(client, 'getService').mockResolvedValue({
      data: mockPublishedService as unknown as client.AdminServiceDetail,
      etag: 3,
    });

    renderServicePage('64f1a2b3c4d5e6f7a8b9c0d1');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /edit: cloud penetration testing/i })).toBeTruthy();
    });

    expect(screen.queryByRole('link', { name: /view on public site/i })).toBeNull();
  });
});
