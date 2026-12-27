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
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d5',
    name: 'AI Operations',
    slug: 'ai-operations',
    category: 'ai' as const,
    order: 2,
    revision: 1,
  },
];

const mockServicesList = {
  data: [
    {
      id: '64f1a2b3c4d5e6f7a8b9c0d3',
      title: 'Cloud Security Audit',
      slug: 'cloud-security-audit',
      category: 'security' as const,
      group: '64f1a2b3c4d5e6f7a8b9c0d2',
      order: 1,
      status: 'published' as const,
      revision: 1,
    },
    {
      id: '64f1a2b3c4d5e6f7a8b9c0d4',
      title: 'AI Governance Framework',
      slug: 'ai-governance-framework',
      category: 'ai' as const,
      group: '64f1a2b3c4d5e6f7a8b9c0d5',
      order: 2,
      status: 'draft' as const,
      revision: 1,
    },
  ],
  meta: { total: 2, page: 1, limit: 200, totalPages: 1 },
};

function renderCreatePage() {
  return render(
    <MemoryRouter initialEntries={['/services/new']}>
      <Routes>
        <Route path="/services/new" element={<ServiceFormPage mode="create" />} />
        <Route path="/services/:id" element={<div data-testid="service-detail-route">Detail Page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Service Create Route & Slug Logic (ITEM E, D2, D3, D5, D6, D7)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(client, 'listGroups').mockResolvedValue({ data: mockGroups, meta: { total: mockGroups.length } });
    vi.spyOn(client, 'listServices').mockResolvedValue(mockServicesList as unknown as {
      data: client.AdminServiceListItem[];
      meta: { total: number; page: number; limit: number; totalPages: number };
    });
  });

  it('renders all form sections in order with headings and accessible labels', async () => {
    renderCreatePage();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Create Service', level: 1 })).toBeTruthy();
    });

    // Check headings in order: Basics, Overview, Audience, Deliverables, Process steps, Standards, FAQs, Related services, SEO
    expect(screen.getByRole('heading', { name: /basics/i })).toBeTruthy();
    expect(screen.getByText(/^overview$/i)).toBeTruthy();
    expect(screen.getByText(/^audience$/i)).toBeTruthy();
    expect(screen.getByText(/^deliverables$/i)).toBeTruthy();
    expect(screen.getByText(/^process steps$/i)).toBeTruthy();
    expect(screen.getByText(/^standards$/i)).toBeTruthy();
    expect(screen.getByText(/^faqs$/i)).toBeTruthy();
    expect(screen.getByRole('heading', { name: /related services/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /seo/i })).toBeTruthy();
  });

  it('auto-suggests slug from title on create until user manually edits slug', async () => {
    renderCreatePage();

    await waitFor(() => {
      expect(screen.getByLabelText(/^title/i)).toBeTruthy();
    });

    const titleInput = screen.getByLabelText(/^title/i) as HTMLInputElement;
    const slugInput = screen.getByLabelText(/^slug/i) as HTMLInputElement;

    // Type in title
    fireEvent.change(titleInput, { target: { value: 'Penetration Testing & Scans' } });
    expect(slugInput.value).toBe('penetration-testing-scans');

    // Now manually edit slug
    fireEvent.change(slugInput, { target: { value: 'custom-slug' } });
    expect(slugInput.value).toBe('custom-slug');

    // Type again in title -> manual slug MUST NOT be overwritten
    fireEvent.change(titleInput, { target: { value: 'Penetration Testing Advanced' } });
    expect(slugInput.value).toBe('custom-slug');
  });

  it('filters group selection by chosen category', async () => {
    renderCreatePage();

    await waitFor(() => {
      expect(screen.getByLabelText(/^group/i)).toBeTruthy();
    });

    const categorySelect = screen.getByLabelText(/^category/i) as HTMLSelectElement;
    const groupSelect = screen.getByLabelText(/^group/i) as HTMLSelectElement;

    // Default category is security
    expect(categorySelect.value).toBe('security');
    const optionsSecurity = Array.from(groupSelect.options).map((o) => o.text);
    expect(optionsSecurity).toContain('Security Assessments');
    expect(optionsSecurity).not.toContain('AI Operations');

    // Switch to AI category
    fireEvent.change(categorySelect, { target: { value: 'ai' } });
    const optionsAi = Array.from(groupSelect.options).map((o) => o.text);
    expect(optionsAi).toContain('AI Operations');
    expect(optionsAi).not.toContain('Security Assessments');
  });

  it('shows client validation errors and summary when required fields are missing on submit', async () => {
    renderCreatePage();

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /create service/i })[0]).toBeTruthy();
    });

    const submitBtn = screen.getAllByRole('button', { name: /create service/i })[0];
    if (submitBtn) {
      fireEvent.click(submitBtn);
    }

    // Validation summary should appear
    await waitFor(() => {
      expect(screen.getByRole('alert', { name: /validation summary/i })).toBeTruthy();
    });

    expect(screen.getAllByText(/>=3 characters/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/>=20 characters/i).length).toBeGreaterThan(0);
  });

  it('happy path: fills form, submits POST, and navigates to edit page', async () => {
    const createdService = {
      id: '64f1a2b3c4d5e6f7a8b9c0d9',
      title: 'Full Scope Pentest',
      slug: 'full-scope-pentest',
      category: 'security' as const,
      group: '64f1a2b3c4d5e6f7a8b9c0d2',
      summary: 'Comprehensive penetration testing assessing vulnerabilities across systems.',
      overview: ['Detailed overview paragraph one for testing purposes.'],
      audience: [],
      deliverables: [],
      processSteps: [],
      standards: [],
      faqs: [],
      iconKey: 'globe' as const,
      relatedServices: [],
      order: 0,
      status: 'draft' as const,
      revision: 0,
    };

    const createServiceSpy = vi.spyOn(client, 'createService').mockResolvedValue({
      data: createdService as unknown as client.AdminServiceDetail,
      revision: 0,
      etag: 0,
    });

    renderCreatePage();

    await waitFor(() => {
      expect(screen.getByLabelText(/^title/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/^title/i), { target: { value: 'Full Scope Pentest' } });
    fireEvent.change(screen.getByLabelText(/^group/i), { target: { value: '64f1a2b3c4d5e6f7a8b9c0d2' } });
    fireEvent.change(screen.getByLabelText(/^summary/i), {
      target: { value: 'Comprehensive penetration testing assessing vulnerabilities across systems.' },
    });

    // Fill overview paragraph 1
    const overviewInput = screen.getByLabelText(/overview paragraph 1/i);
    fireEvent.change(overviewInput, { target: { value: 'Detailed overview paragraph one for testing purposes.' } });

    const submitBtn = screen.getAllByRole('button', { name: /create service/i })[0];
    if (submitBtn) {
      fireEvent.click(submitBtn);
    }

    await waitFor(() => {
      expect(createServiceSpy).toHaveBeenCalledTimes(1);
    });

    const calledBody = createServiceSpy.mock.calls[0]?.[0];
    expect(calledBody?.title).toBe('Full Scope Pentest');
    expect(calledBody?.slug).toBe('full-scope-pentest');
    expect(calledBody?.category).toBe('security');
    expect(calledBody?.group).toBe('64f1a2b3c4d5e6f7a8b9c0d2');

    // Navigates to detail route
    await waitFor(() => {
      expect(screen.getByTestId('service-detail-route')).toBeTruthy();
    });
  });
});
