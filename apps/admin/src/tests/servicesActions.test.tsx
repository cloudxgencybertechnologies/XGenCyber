import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import * as client from '../api/client.js';
import { ApiError } from '../api/client.js';
import { ErrorCodes } from '@site/shared';
import { mockGroups, mockServices, toMockDetail, renderServicesPage } from './servicesMock.js';

describe('Row Actions & Conflict Handling (D4, D8)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(client, 'listGroups').mockResolvedValue({
      data: mockGroups,
      meta: { total: mockGroups.length },
    });
    vi.spyOn(client, 'listServices').mockResolvedValue({
      data: mockServices,
      meta: { total: mockServices.length, page: 1, limit: 20 },
    });
  });

  it('publish flow: opens ConfirmDialog, cancel vs confirm calls publishService with revision', async () => {
    const publishSpy = vi.spyOn(client, 'publishService').mockResolvedValue({
      data: toMockDetail(mockServices[1]!, { status: 'published', revision: 2 }),
      revision: 2,
      etag: 2,
    });

    renderServicesPage();

    await waitFor(() => {
      expect(screen.getByText('Cloud Security Audit')).toBeTruthy();
    });

    // Find Publish button for draft service (Cloud Security Audit)
    const publishButtons = screen.getAllByRole('button', { name: /^publish$/i });
    expect(publishButtons.length).toBeGreaterThanOrEqual(1);

    // Click Publish -> opens dialog
    fireEvent.click(publishButtons[0]!);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Are you sure you want to publish "Cloud Security Audit"\?/)).toBeTruthy();

    // Cancel button closes dialog without calling API
    const cancelButton = screen.getByRole('button', { name: /cancel/i });
    fireEvent.click(cancelButton);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(publishSpy).not.toHaveBeenCalled();

    // Open again and confirm
    fireEvent.click(publishButtons[0]!);
    const confirmButton = screen.getAllByRole('button', { name: /^publish$/i }).find(
      (btn) => btn.closest('[role="dialog"]') !== null,
    );
    expect(confirmButton).toBeTruthy();
    fireEvent.click(confirmButton!);

    await waitFor(() => {
      expect(publishSpy).toHaveBeenCalledWith('64f1a2b3c4d5e6f7a8b9c0d3', 1);
    });
  });

  it('publish failure with missing fields renders Alert with missing fields list', async () => {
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

    renderServicesPage();

    await waitFor(() => {
      expect(screen.getByText('Cloud Security Audit')).toBeTruthy();
    });

    const publishButton = screen.getAllByRole('button', { name: /^publish$/i })[0]!;
    fireEvent.click(publishButton);

    const confirmButton = screen.getAllByRole('button', { name: /^publish$/i }).find(
      (btn) => btn.closest('[role="dialog"]') !== null,
    )!;
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(screen.getByText(/Service content is not ready for publishing/)).toBeTruthy();
      expect(screen.getByText(/Required Fields to Publish:/i)).toBeTruthy();
      expect(screen.getByText(/summary: String must contain at least 20 character\(s\)/)).toBeTruthy();
      expect(screen.getByText(/overview: Publishing requires at least one overview paragraph/)).toBeTruthy();
    });
  });

  it('409 CONFLICT flow shows reload banner and Reload button that refetches list', async () => {
    const listSpy = vi.spyOn(client, 'listServices');
    vi.spyOn(client, 'publishService').mockRejectedValueOnce(
      new ApiError({
        status: 409,
        code: ErrorCodes.CONFLICT,
        message: 'Document has been modified',
      }),
    );

    renderServicesPage();

    await waitFor(() => {
      expect(screen.getByText('Cloud Security Audit')).toBeTruthy();
    });

    const publishButton = screen.getAllByRole('button', { name: /^publish$/i })[0]!;
    fireEvent.click(publishButton);

    const confirmButton = screen.getAllByRole('button', { name: /^publish$/i }).find(
      (btn) => btn.closest('[role="dialog"]') !== null,
    )!;
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(
        screen.getByText('This service was changed by someone else. Reload to see the latest version.'),
      ).toBeTruthy();
    });

    const reloadButton = screen.getByRole('button', { name: /reload/i });
    expect(reloadButton).toBeTruthy();

    const initialCalls = listSpy.mock.calls.length;
    fireEvent.click(reloadButton);

    await waitFor(() => {
      expect(listSpy.mock.calls.length).toBeGreaterThan(initialCalls);
    });
  });

  it('unpublish flow: opens ConfirmDialog and calls unpublishService with revision', async () => {
    const unpublishSpy = vi.spyOn(client, 'unpublishService').mockResolvedValue({
      data: toMockDetail(mockServices[0]!, { status: 'draft', revision: 4 }),
      revision: 4,
      etag: 4,
    });

    renderServicesPage();

    await waitFor(() => {
      expect(screen.getByText('Penetration Testing')).toBeTruthy();
    });

    const unpublishButton = screen.getAllByRole('button', { name: /^unpublish$/i })[0]!;
    fireEvent.click(unpublishButton);

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Are you sure you want to unpublish "Penetration Testing"\?/)).toBeTruthy();

    const confirmButton = screen.getAllByRole('button', { name: /^unpublish$/i }).find(
      (btn) => btn.closest('[role="dialog"]') !== null,
    )!;
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(unpublishSpy).toHaveBeenCalledWith('64f1a2b3c4d5e6f7a8b9c0d1', 3);
    });
  });

  it('delete flow: opens danger ConfirmDialog and calls deleteService with revision', async () => {
    const deleteSpy = vi.spyOn(client, 'deleteService').mockResolvedValue({
      success: true,
    });

    renderServicesPage();

    await waitFor(() => {
      expect(screen.getByText('Cloud Security Audit')).toBeTruthy();
    });

    // Draft service has Delete button
    const deleteButton = screen.getByRole('button', { name: /^delete$/i });
    fireEvent.click(deleteButton);

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Are you sure you want to delete "Cloud Security Audit"\?/)).toBeTruthy();

    // Cancel closes
    const cancelButton = screen.getByRole('button', { name: /cancel/i });
    fireEvent.click(cancelButton);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(deleteSpy).not.toHaveBeenCalled();

    // Confirm calls API
    fireEvent.click(deleteButton);
    const confirmButton = screen.getAllByRole('button', { name: /^delete$/i }).find(
      (btn) => btn.closest('[role="dialog"]') !== null,
    )!;
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('64f1a2b3c4d5e6f7a8b9c0d3', 1);
    });
  });
});
