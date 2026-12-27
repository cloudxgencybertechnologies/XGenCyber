import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import * as client from '../api/client.js';
import { ApiError } from '../api/client.js';
import { ErrorCodes } from '@site/shared';
import { mockGroups, mockServices, renderServicesPage } from './servicesMock.js';

describe('Accessible Service Reordering (D5, D8)', () => {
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

  it('disables Move up / Move down buttons when unfiltered by group and shows explanatory note', async () => {
    renderServicesPage();

    await waitFor(() => {
      expect(screen.getByText('Penetration Testing')).toBeTruthy();
    });

    expect(
      screen.getByText(
        /Note: To reorder services with Move Up \/ Move Down buttons, select a specific Group in the filter above\./i,
      ),
    ).toBeTruthy();

    const moveUpButtons = screen.getAllByRole('button', { name: /move .* up/i });
    const moveDownButtons = screen.getAllByRole('button', { name: /move .* down/i });

    expect(moveUpButtons.length).toBe(3);
    expect(moveDownButtons.length).toBe(3);

    moveUpButtons.forEach((btn) => {
      expect((btn as HTMLButtonElement).disabled).toBe(true);
    });
    moveDownButtons.forEach((btn) => {
      expect((btn as HTMLButtonElement).disabled).toBe(true);
    });
  });

  it('enables Move buttons when filtered by group and sends atomic reorder payload on click', async () => {
    const reorderSpy = vi.spyOn(client, 'reorderServices').mockResolvedValue({
      success: true,
    });

    renderServicesPage('?group=64f1a2b3c4d5e6f7a8b9c0d2');

    await waitFor(() => {
      expect(screen.getByText('Penetration Testing')).toBeTruthy();
      expect(screen.getByText('Cloud Security Audit')).toBeTruthy();
    });

    // Filtered to Security Assessments (2 services)
    const moveUpPen = screen.getByRole('button', { name: /move penetration testing up/i }) as HTMLButtonElement;
    const moveDownPen = screen.getByRole('button', { name: /move penetration testing down/i }) as HTMLButtonElement;
    const moveUpCloud = screen.getByRole('button', { name: /move cloud security audit up/i }) as HTMLButtonElement;
    const moveDownCloud = screen.getByRole('button', { name: /move cloud security audit down/i }) as HTMLButtonElement;

    // First item: Move up is disabled, Move down is enabled
    expect(moveUpPen.disabled).toBe(true);
    expect(moveDownPen.disabled).toBe(false);

    // Second (last) item: Move up is enabled, Move down is disabled
    expect(moveUpCloud.disabled).toBe(false);
    expect(moveDownCloud.disabled).toBe(true);

    // Click Move down on first item -> swaps with second item
    fireEvent.click(moveDownPen);

    await waitFor(() => {
      expect(reorderSpy).toHaveBeenCalledTimes(1);
      expect(reorderSpy).toHaveBeenCalledWith([
        { id: '64f1a2b3c4d5e6f7a8b9c0d3', order: 1, group: '64f1a2b3c4d5e6f7a8b9c0d2' },
        { id: '64f1a2b3c4d5e6f7a8b9c0d1', order: 2, group: '64f1a2b3c4d5e6f7a8b9c0d2' },
      ]);
    });
  });

  it('handles reorder failure, displays server error message, and reloads list', async () => {
    const listSpy = vi.spyOn(client, 'listServices');
    vi.spyOn(client, 'reorderServices').mockRejectedValueOnce(
      new ApiError({
        status: 409,
        code: ErrorCodes.CONFLICT,
        message: 'A service changed during reorder',
      }),
    );

    renderServicesPage('?group=64f1a2b3c4d5e6f7a8b9c0d2');

    await waitFor(() => {
      expect(screen.getByText('Penetration Testing')).toBeTruthy();
    });

    const moveDownPen = screen.getByRole('button', { name: /move penetration testing down/i });
    const initialCalls = listSpy.mock.calls.length;
    fireEvent.click(moveDownPen);

    await waitFor(() => {
      expect(screen.getByText(/A service changed during reorder/i)).toBeTruthy();
      expect(listSpy.mock.calls.length).toBeGreaterThan(initialCalls);
    });
  });

  it('sends full-group reorder payload including all group items with 1-based order', async () => {
    const threeServicesGroup = [
      {
        id: '64f1a2b3c4d5e6f7a8b9c0d1',
        title: 'Penetration Testing',
        slug: 'penetration-testing',
        category: 'security' as const,
        group: '64f1a2b3c4d5e6f7a8b9c0d2',
        order: 10,
        status: 'published' as const,
        publishedAt: new Date('2026-01-01T00:00:00.000Z'),
        revision: 1,
      },
      {
        id: '64f1a2b3c4d5e6f7a8b9c0d3',
        title: 'Cloud Security Audit',
        slug: 'cloud-security-audit',
        category: 'security' as const,
        group: '64f1a2b3c4d5e6f7a8b9c0d2',
        order: 20,
        status: 'draft' as const,
        publishedAt: null,
        revision: 1,
      },
      {
        id: '64f1a2b3c4d5e6f7a8b9c0d6',
        title: 'Red Team Assessment',
        slug: 'red-team-assessment',
        category: 'security' as const,
        group: '64f1a2b3c4d5e6f7a8b9c0d2',
        order: 30,
        status: 'draft' as const,
        publishedAt: null,
        revision: 1,
      },
    ];

    vi.spyOn(client, 'listServices').mockResolvedValue({
      data: threeServicesGroup,
      meta: { total: 3, page: 1, limit: 100 },
    });

    const reorderSpy = vi.spyOn(client, 'reorderServices').mockResolvedValue({
      success: true,
    });

    renderServicesPage('?group=64f1a2b3c4d5e6f7a8b9c0d2');

    await waitFor(() => {
      expect(screen.getByText('Red Team Assessment')).toBeTruthy();
    });

    // Move Penetration Testing (index 0) down to index 1
    const moveDownPen = screen.getByRole('button', { name: /move penetration testing down/i });
    fireEvent.click(moveDownPen);

    await waitFor(() => {
      expect(reorderSpy).toHaveBeenCalledTimes(1);
      expect(reorderSpy).toHaveBeenCalledWith([
        { id: '64f1a2b3c4d5e6f7a8b9c0d3', order: 1, group: '64f1a2b3c4d5e6f7a8b9c0d2' },
        { id: '64f1a2b3c4d5e6f7a8b9c0d1', order: 2, group: '64f1a2b3c4d5e6f7a8b9c0d2' },
        { id: '64f1a2b3c4d5e6f7a8b9c0d6', order: 3, group: '64f1a2b3c4d5e6f7a8b9c0d2' },
      ]);
    });
  });

  it('uses semantic design token classes instead of raw emerald/rose/amber classes for badges and action buttons', async () => {
    const { container } = renderServicesPage();

    await waitFor(() => {
      expect(screen.getByText('Penetration Testing')).toBeTruthy();
    });

    // No raw tailwind color classes
    expect(container.innerHTML).not.toMatch(/emerald/i);
    expect(container.innerHTML).not.toMatch(/amber/i);
    expect(container.innerHTML).not.toMatch(/rose/i);

    // Semantic tokens present
    expect(container.innerHTML).toMatch(/bg-success-bg/);
    expect(container.innerHTML).toMatch(/text-success-text/);
    expect(container.innerHTML).toMatch(/text-warn-text/);
    expect(container.innerHTML).toMatch(/text-danger-text/);
  });
});
