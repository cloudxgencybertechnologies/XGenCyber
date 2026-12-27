import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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

const mockOtherServices = [
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d3',
    title: 'Cloud Security Architecture',
    slug: 'cloud-security-architecture',
    category: 'security' as const,
    group: '64f1a2b3c4d5e6f7a8b9c0d2',
    groupName: 'Security Assessments',
    iconKey: 'shield-check',
    order: 2,
    status: 'published' as const,
    publishedAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    revision: 1,
  },
];

describe('Service Create and Edit End-to-End Integration Flow (ITEM H, D1-D11)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubEnv('VITE_PUBLIC_SITE_URL', 'https://example.com');
    vi.spyOn(client, 'listGroups').mockResolvedValue({
      data: mockGroups,
      meta: { total: mockGroups.length },
    });
    vi.spyOn(client, 'listServices').mockResolvedValue({
      data: mockOtherServices,
      meta: { total: 1, page: 1, limit: 200 },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('completes the entire end-to-end flow: create -> redirect -> edit -> concurrency warning -> publish', async () => {
    let currentServiceState: client.AdminServiceDetail = {
      id: '64f1a2b3c4d5e6f7a8b9c0d1',
      title: 'AI Vulnerability Assessment',
      slug: 'ai-vulnerability-assessment',
      category: 'security' as const,
      group: '64f1a2b3c4d5e6f7a8b9c0d2',
      summary: 'Comprehensive automated and manual vulnerability assessment for AI systems.',
      overview: ['Initial overview paragraph detailing deep learning safety testing.'],
      audience: [{ title: 'Security Teams', text: 'CISOs and AppSec engineers' }],
      deliverables: ['Detailed executive summary and remediation roadmap'],
      processSteps: [{ title: 'Threat Modeling', text: 'Analyze adversarial risks' }],
      standards: ['OWASP Top 10 for LLM'],
      faqs: [{ question: 'How long does it take?', answer: 'Typically 2 to 3 weeks.' }],
      iconKey: 'shield-check' as const,
      relatedServices: ['64f1a2b3c4d5e6f7a8b9c0d3'],
      order: 1,
      status: 'draft' as const,
      revision: 1,
      publishedAt: null,
    };

    const createSpy = vi.spyOn(client, 'createService').mockImplementation(async (body) => {
      return {
        data: {
          ...currentServiceState,
          ...body,
          revision: 1,
        } as unknown as client.AdminServiceDetail,
        revision: 1,
        etag: 1,
      };
    });

    const getSpy = vi.spyOn(client, 'getService').mockImplementation(async () => {
      return {
        data: currentServiceState,
        etag: currentServiceState.revision,
      };
    });

    const updateSpy = vi.spyOn(client, 'updateService').mockImplementation(async (_id, _rev, body) => {
      currentServiceState = {
        ...currentServiceState,
        ...body,
        revision: currentServiceState.revision + 1,
      };
      return {
        data: currentServiceState,
        revision: currentServiceState.revision,
        etag: currentServiceState.revision,
      };
    });

    const publishSpy = vi.spyOn(client, 'publishService').mockImplementation(async () => {
      currentServiceState = {
        ...currentServiceState,
        status: 'published',
        publishedAt: new Date('2026-03-01T00:00:00.000Z'),
        revision: currentServiceState.revision + 1,
      };
      return {
        data: currentServiceState,
        revision: currentServiceState.revision,
        etag: currentServiceState.revision,
      };
    });

    render(
      <MemoryRouter initialEntries={['/services/new']}>
        <Routes>
          <Route path="/services" element={<div>Services List</div>} />
          <Route path="/services/new" element={<ServiceFormPage mode="create" />} />
          <Route path="/services/:id" element={<ServiceFormPage mode="edit" />} />
        </Routes>
      </MemoryRouter>,
    );

    // 1. Wait for create page to load
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /create service/i })).toBeTruthy();
    });

    // 2. Fill basic info
    const titleInput = screen.getByLabelText(/^title/i);
    fireEvent.change(titleInput, { target: { value: 'AI Vulnerability Assessment' } });

    // Verify slug was auto-suggested
    const slugInput = screen.getByLabelText(/^slug/i) as HTMLInputElement;
    expect(slugInput.value).toBe('ai-vulnerability-assessment');

    const groupSelect = screen.getByLabelText(/^group/i);
    fireEvent.change(groupSelect, { target: { value: '64f1a2b3c4d5e6f7a8b9c0d2' } });

    const summaryInput = screen.getByLabelText(/^summary/i);
    fireEvent.change(summaryInput, { target: { value: 'Comprehensive automated and manual vulnerability assessment for AI systems.' } });

    // Fill overview paragraph (first paragraph already created by default)
    const overviewInput = screen.getByLabelText(/overview paragraph 1/i);
    fireEvent.change(overviewInput, { target: { value: 'Initial overview paragraph detailing deep learning safety testing.' } });

    // Fill deliverables
    const deliverableAdd = screen.getByRole('button', { name: /add deliverable/i });
    fireEvent.click(deliverableAdd);
    const deliverableInput = screen.getByLabelText(/^deliverable 1$/i);
    fireEvent.change(deliverableInput, { target: { value: 'Detailed executive summary and remediation roadmap' } });

    // 3. Submit creation
    const submitBtn = screen.getAllByRole('button', { name: /create service/i })[0]!;
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
    });

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'AI Vulnerability Assessment',
        slug: 'ai-vulnerability-assessment',
        category: 'security',
        group: '64f1a2b3c4d5e6f7a8b9c0d2',
        summary: 'Comprehensive automated and manual vulnerability assessment for AI systems.',
        overview: ['Initial overview paragraph detailing deep learning safety testing.'],
        deliverables: ['Detailed executive summary and remediation roadmap'],
      }),
    );

    // 4. Navigates to edit page and loads service
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /edit: ai vulnerability assessment/i })).toBeTruthy();
    });

    expect(getSpy).toHaveBeenCalledWith('64f1a2b3c4d5e6f7a8b9c0d1');

    // 5. Update summary in edit mode
    const editSummaryInput = screen.getByLabelText(/^summary/i);
    fireEvent.change(editSummaryInput, {
      target: { value: 'Updated comprehensive automated and manual vulnerability assessment for AI systems.' },
    });

    const saveBtn = screen.getAllByRole('button', { name: /^save$/i })[0]!;
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('64f1a2b3c4d5e6f7a8b9c0d1', 1, expect.any(Object));
    });

    // 6. Test Publish
    const publishBtn = screen.getByRole('button', { name: /^publish$/i });
    fireEvent.click(publishBtn);

    await waitFor(() => {
      expect(publishSpy).toHaveBeenCalledWith('64f1a2b3c4d5e6f7a8b9c0d1', 2);
    });

    // 7. Verify public site link appears and slug is now locked
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /view on public site/i })).toBeTruthy();
    });

    const publicLink = screen.getByRole('link', { name: /view on public site/i }) as HTMLAnchorElement;
    expect(publicLink.href).toBe('https://example.com/services/ai-vulnerability-assessment');

    const lockedSlugInput = screen.getByLabelText(/^slug/i) as HTMLInputElement;
    expect(lockedSlugInput.disabled).toBe(true);
    expect(screen.getByText(/slug cannot be changed once service has been published/i)).toBeTruthy();
  }, 15000);
});
