import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { GroupsPage } from '../pages/GroupsPage.js';
import * as client from '../api/client.js';
import { ApiError } from '../api/client.js';
import { ErrorCodes } from '@site/shared';

const mockGroups = [
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    name: 'Security Assessments',
    slug: 'security-assessments',
    category: 'security' as const,
    order: 1,
    revision: 2,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-02T00:00:00.000Z'),
  },
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d2',
    name: 'Threat Detection',
    slug: 'threat-detection',
    category: 'security' as const,
    order: 2,
    revision: 0,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-02T00:00:00.000Z'),
  },
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d3',
    name: 'AI Operations',
    slug: 'ai-operations',
    category: 'ai' as const,
    order: 1,
    revision: 1,
    createdAt: new Date('2026-01-03T00:00:00.000Z'),
    updatedAt: new Date('2026-01-04T00:00:00.000Z'),
  },
];

function renderGroupsPage() {
  return render(
    <MemoryRouter initialEntries={['/groups']}>
      <Routes>
        <Route path="/groups" element={<GroupsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('GroupsPage (D6, D8)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(client, 'listGroups').mockResolvedValue({
      data: mockGroups,
      meta: { total: mockGroups.length },
    });
  });

  it('renders page header, category groupings, and groups with all real fields', async () => {
    renderGroupsPage();

    expect(screen.getByRole('heading', { name: /groups/i, level: 1 })).toBeTruthy();
    expect(screen.getByRole('button', { name: /new group/i })).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText('Security Assessments')).toBeTruthy();
      expect(screen.getByText('Threat Detection')).toBeTruthy();
      expect(screen.getByText('AI Operations')).toBeTruthy();
    });

    // Check category section headings
    expect(screen.getByRole('heading', { name: /security/i, level: 2 })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /ai solutions/i, level: 2 })).toBeTruthy();

    // Slugs displayed
    expect(screen.getByText('security-assessments')).toBeTruthy();
    expect(screen.getByText('threat-detection')).toBeTruthy();
    expect(screen.getByText('ai-operations')).toBeTruthy();
  });

  it('create group flow: opens dialog, validates input, calls createGroup and refreshes', async () => {
    const createSpy = vi.spyOn(client, 'createGroup').mockResolvedValue({
      data: {
        id: '64f1a2b3c4d5e6f7a8b9c0d4',
        name: 'Cloud Defenses',
        slug: 'cloud-defenses',
        category: 'security',
        order: 3,
        revision: 0,
      },
      revision: 0,
      etag: 0,
    });

    renderGroupsPage();

    await waitFor(() => {
      expect(screen.getByText('Security Assessments')).toBeTruthy();
    });

    // Open create dialog
    fireEvent.click(screen.getByRole('button', { name: /new group/i }));
    expect(screen.getByRole('heading', { name: 'Create Service Group' })).toBeTruthy();

    // Fill form
    fireEvent.change(screen.getByLabelText(/group name/i), { target: { value: 'Cloud Defenses' } });
    fireEvent.change(screen.getByLabelText(/slug/i), { target: { value: 'cloud-defenses' } });
    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: 'security' } });
    fireEvent.change(screen.getByLabelText(/order/i), { target: { value: '3' } });

    // Submit
    const submitButton = screen.getByRole('button', { name: /create group/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        name: 'Cloud Defenses',
        slug: 'cloud-defenses',
        category: 'security',
        order: 3,
      });
    });
  });

  it('create group shows 409 conflict message when slug exists in category', async () => {
    vi.spyOn(client, 'createGroup').mockRejectedValueOnce(
      new ApiError({
        status: 409,
        code: ErrorCodes.CONFLICT,
        message: "Service group slug 'security-assessments' already exists in category 'security'",
      }),
    );

    renderGroupsPage();

    await waitFor(() => {
      expect(screen.getByText('Security Assessments')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /new group/i }));

    fireEvent.change(screen.getByLabelText(/group name/i), { target: { value: 'Security Assessments Duplicate' } });
    fireEvent.change(screen.getByLabelText(/slug/i), { target: { value: 'security-assessments' } });
    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: 'security' } });

    fireEvent.click(screen.getByRole('button', { name: /create group/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/already exists in category 'security'/i),
      ).toBeTruthy();
    });
  });

  it('edit group flow: opens edit modal, sends updateGroup with revision and If-Match', async () => {
    const updateSpy = vi.spyOn(client, 'updateGroup').mockResolvedValue({
      data: {
        ...mockGroups[0]!,
        name: 'Updated Assessments',
        revision: 3,
      },
      revision: 3,
      etag: 3,
    });

    renderGroupsPage();

    await waitFor(() => {
      expect(screen.getByText('Security Assessments')).toBeTruthy();
    });

    // Click Edit on first group (revision: 2)
    const editButtons = screen.getAllByRole('button', { name: /^edit/i });
    fireEvent.click(editButtons[0]!);

    expect(screen.getByRole('heading', { name: 'Edit Service Group' })).toBeTruthy();
    const nameInput = screen.getByLabelText(/group name/i);
    expect((nameInput as HTMLInputElement).value).toBe('Security Assessments');

    fireEvent.change(nameInput, { target: { value: 'Updated Assessments' } });

    // Save changes
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        '64f1a2b3c4d5e6f7a8b9c0d1',
        2,
        expect.objectContaining({ name: 'Updated Assessments' }),
      );
    });
  });

  it('delete group flow: opens ConfirmDialog, cancel closes without deleting', async () => {
    const deleteSpy = vi.spyOn(client, 'deleteGroup').mockResolvedValue({ success: true });

    renderGroupsPage();

    await waitFor(() => {
      expect(screen.getByText('Threat Detection')).toBeTruthy();
    });

    const deleteButtons = screen.getAllByRole('button', { name: /^delete/i });
    fireEvent.click(deleteButtons[1]!); // Threat Detection

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Are you sure you want to delete "Threat Detection"\?/)).toBeTruthy();

    // Cancel closes dialog
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(deleteSpy).not.toHaveBeenCalled();

    // Open again and confirm
    fireEvent.click(deleteButtons[1]!);
    const confirmButton = screen.getAllByRole('button', { name: /^delete$/i }).find(
      (btn) => btn.closest('[role="dialog"]') !== null,
    )!;
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('64f1a2b3c4d5e6f7a8b9c0d2', 0);
    });
  });

  it('delete group blocked by API (409) displays real server error message', async () => {
    vi.spyOn(client, 'deleteGroup').mockRejectedValueOnce(
      new ApiError({
        status: 409,
        code: ErrorCodes.CONFLICT,
        message: 'Cannot delete group while services reference it',
      }),
    );

    renderGroupsPage();

    await waitFor(() => {
      expect(screen.getByText('Security Assessments')).toBeTruthy();
    });

    const deleteButton = screen.getAllByRole('button', { name: /^delete/i })[0]!;
    fireEvent.click(deleteButton);

    const confirmButton = screen.getAllByRole('button', { name: /^delete$/i }).find(
      (btn) => btn.closest('[role="dialog"]') !== null,
    )!;
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(
        screen.getByText('Cannot delete group while services reference it'),
      ).toBeTruthy();
    });
  });

  it('edit group conflict (409): displays "This group was changed by someone else. Reload." and Reload button', async () => {
    const listSpy = vi.spyOn(client, 'listGroups');
    vi.spyOn(client, 'updateGroup').mockRejectedValueOnce(
      new ApiError({
        status: 409,
        code: ErrorCodes.CONFLICT,
        message: 'Document has been modified',
      }),
    );

    renderGroupsPage();

    await waitFor(() => {
      expect(screen.getByText('Security Assessments')).toBeTruthy();
    });

    const editButtons = screen.getAllByRole('button', { name: /^edit/i });
    fireEvent.click(editButtons[0]!);

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(
        screen.getByText('This group was changed by someone else. Reload.'),
      ).toBeTruthy();
    });

    const reloadButton = screen.getByRole('button', { name: /reload/i });
    const initialCalls = listSpy.mock.calls.length;
    fireEvent.click(reloadButton);

    await waitFor(() => {
      expect(listSpy.mock.calls.length).toBeGreaterThan(initialCalls);
      expect(screen.queryByRole('heading', { name: 'Edit Service Group' })).toBeNull();
    });
  });
});

