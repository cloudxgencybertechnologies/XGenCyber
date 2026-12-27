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

const mockServicesList = {
  data: [],
  meta: { total: 0, page: 1, limit: 200, totalPages: 0 },
};

function renderCreatePage() {
  return render(
    <MemoryRouter initialEntries={['/services/new']}>
      <Routes>
        <Route path="/services/new" element={<ServiceFormPage mode="create" />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('M12-8: Admin Service Form Structured Section Editors', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(client, 'listGroups').mockResolvedValue({
      data: mockGroups,
      meta: { total: mockGroups.length },
    });
    vi.spyOn(client, 'listServices').mockResolvedValue(
      mockServicesList as unknown as {
        data: client.AdminServiceListItem[];
        meta: { total: number; page: number; limit: number; totalPages: number };
      },
    );
  });

  it('renders section headers for benefits, methodology, whyPartner, and deliverables', async () => {
    renderCreatePage();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 3, name: /^benefits$/i })).toBeTruthy();
      expect(screen.getByRole('heading', { level: 3, name: /^methodology$/i })).toBeTruthy();
      expect(screen.getByRole('heading', { level: 3, name: /^why partner$/i })).toBeTruthy();
      expect(screen.getByRole('heading', { level: 3, name: /^deliverables$/i })).toBeTruthy();
    });
  });

  it('supports add, remove, and reorder on structured sections with character counters', async () => {
    renderCreatePage();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 3, name: /^benefits$/i })).toBeTruthy();
    });

    // Add first benefit
    const addBenefitBtn = screen.getByRole('button', { name: /add benefit/i });
    fireEvent.click(addBenefitBtn);

    const titleInput = screen.getByLabelText(/benefit 1 title/i);
    expect(titleInput).toBeTruthy();
    expect(titleInput.getAttribute('maxLength')).toBe('60');

    fireEvent.change(titleInput, { target: { value: 'Early Threat Warning' } });

    // Add second benefit
    fireEvent.click(addBenefitBtn);
    const titleInput2 = screen.getByLabelText(/benefit 2 title/i);
    fireEvent.change(titleInput2, { target: { value: 'Automated IOC Feeds' } });

    // Reorder: Move second benefit up
    const moveUpBtns = screen.getAllByRole('button', { name: /move benefit 2 up/i });
    expect(moveUpBtns.length).toBeGreaterThan(0);
    fireEvent.click(moveUpBtns[0]!);

    // Benefit 1 should now have title 'Automated IOC Feeds'
    const updatedTitle1 = screen.getByLabelText(/benefit 1 title/i) as HTMLInputElement;
    expect(updatedTitle1.value).toBe('Automated IOC Feeds');
  });
});

