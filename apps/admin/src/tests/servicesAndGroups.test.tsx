import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App.js';
import { clearCachedCsrfToken, setOnUnauthenticated } from '../api/client.js';
import fs from 'node:fs';
import path from 'node:path';
import { createWalkthroughMockFetch, type WalkthroughCallFlags } from './servicesAndGroupsMock.js';

describe('M8d1 Services & Groups End-to-End Integration Walkthrough (ITEM G)', () => {
  const originalFetch = globalThis.fetch;
  let localStorageSpy: ReturnType<typeof vi.spyOn>;
  let sessionStorageSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.history.pushState({}, '', '/');
    clearCachedCsrfToken();
    setOnUnauthenticated(null);
    vi.restoreAllMocks();

    localStorageSpy = vi.spyOn(Storage.prototype, 'setItem');
    sessionStorageSpy = vi.spyOn(Storage.prototype, 'setItem');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('full integration walkthrough: Services -> filter -> publish -> reorder -> Groups -> create -> delete blocked -> delete ok', async () => {
    const flags: WalkthroughCallFlags = {
      publishCalled: false,
      reorderCalled: false,
      createGroupCalled: false,
      deleteGroupBlockedCalled: false,
      deleteGroupOkCalled: false,
    };

    globalThis.fetch = vi.fn().mockImplementation(createWalkthroughMockFetch(flags));

    render(<App />);

    // Step 1: Wait for Dashboard to mount
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeTruthy();
    });

    // Step 2: Navigate to Services
    const servicesNavLink = screen.getAllByRole('link', { name: 'Services' })[0];
    fireEvent.click(servicesNavLink!);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Services' })).toBeTruthy();
      expect(screen.getByText('Penetration Testing')).toBeTruthy();
      expect(screen.getByText('Vulnerability Management')).toBeTruthy();
    });

    // Step 3: Filter by group "Threat Detection" (ID: 64f1a2b3c4d5e6f7a8b9c011)
    const groupFilter = screen.getByLabelText(/^group$/i);
    fireEvent.change(groupFilter, { target: { value: '64f1a2b3c4d5e6f7a8b9c011' } });

    await waitFor(() => {
      expect(window.location.search).toContain('group=64f1a2b3c4d5e6f7a8b9c011');
    });

    // Step 4: Publish Service "Penetration Testing"
    const publishBtn = screen.getAllByRole('button', { name: /^publish$/i })[0]!;
    fireEvent.click(publishBtn);

    // Confirm dialog appears
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(screen.getByText(/Are you sure you want to publish "Penetration Testing"\?/i)).toBeTruthy();
    });

    // Confirm publish
    const confirmPublishBtn = screen.getAllByRole('button', { name: /^publish$/i }).find(
      (btn) => btn.closest('[role="dialog"]') !== null,
    )!;
    fireEvent.click(confirmPublishBtn);

    await waitFor(() => {
      expect(flags.publishCalled).toBe(true);
      // Badge should update to Published
      expect(screen.getByText('Published')).toBeTruthy();
    });

    // Step 5: Reorder down on first service
    const moveDownBtn = screen.getByRole('button', { name: /move penetration testing down/i });
    expect((moveDownBtn as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(moveDownBtn);

    await waitFor(() => {
      expect(flags.reorderCalled).toBe(true);
    });

    // Step 6: Navigate to Groups page
    const groupsNavLink = screen.getAllByRole('link', { name: 'Groups' })[0];
    fireEvent.click(groupsNavLink!);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Service Groups' })).toBeTruthy();
      expect(screen.getByText('Threat Detection')).toBeTruthy();
    });

    // Step 7: Create a new group
    const newGroupBtn = screen.getByRole('button', { name: 'New group' });
    fireEvent.click(newGroupBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Create Service Group' })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/group name/i), { target: { value: 'Incident Response' } });
    fireEvent.change(screen.getByLabelText(/slug/i), { target: { value: 'incident-response' } });

    const createSubmitBtn = screen.getByRole('button', { name: 'Create group' });
    fireEvent.click(createSubmitBtn);

    await waitFor(() => {
      expect(flags.createGroupCalled).toBe(true);
      expect(screen.getByText('Incident Response')).toBeTruthy();
    });

    // Step 8: Attempt to delete referenced group (blocked)
    const deleteThreatBtn = screen.getAllByRole('button', { name: /^delete/i })[0]!;
    fireEvent.click(deleteThreatBtn);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(screen.getByText(/Are you sure you want to delete "Threat Detection"\?/i)).toBeTruthy();
    });

    const confirmDeleteThreatBtn = screen.getAllByRole('button', { name: /^delete$/i }).find(
      (btn) => btn.closest('[role="dialog"]') !== null,
    )!;
    fireEvent.click(confirmDeleteThreatBtn);

    await waitFor(() => {
      expect(flags.deleteGroupBlockedCalled).toBe(true);
      // Error alert displayed
      expect(screen.getByText(/Group is assigned to existing services/i)).toBeTruthy();
    });

    // Step 9: Delete the newly created unreferenced group (succeeds)
    const deleteIncidentBtn = screen.getAllByRole('button', { name: /^delete/i })[1]!;
    fireEvent.click(deleteIncidentBtn);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(screen.getByText(/Are you sure you want to delete "Incident Response"\?/i)).toBeTruthy();
    });

    const confirmDeleteIncidentBtn = screen.getAllByRole('button', { name: /^delete$/i }).find(
      (btn) => btn.closest('[role="dialog"]') !== null,
    )!;
    fireEvent.click(confirmDeleteIncidentBtn);

    await waitFor(() => {
      expect(flags.deleteGroupOkCalled).toBe(true);
    });

    // Step 10: Invariant check - zero writes to web storage across entire flow (SEC-056)
    expect(localStorageSpy).not.toHaveBeenCalled();
    expect(sessionStorageSpy).not.toHaveBeenCalled();
  });

  it('verifies no inline styles or dangerouslySetInnerHTML in ServicesPage and GroupsPage', () => {
    const srcDir = fs.existsSync(path.resolve(process.cwd(), 'src'))
      ? path.resolve(process.cwd(), 'src')
      : path.resolve(process.cwd(), 'apps/admin/src');

    const servicesPageContent = fs.readFileSync(path.join(srcDir, 'pages/ServicesPage.tsx'), 'utf8');
    const groupsPageContent = fs.readFileSync(path.join(srcDir, 'pages/GroupsPage.tsx'), 'utf8');

    expect(servicesPageContent.includes('style={{')).toBe(false);
    expect(servicesPageContent.includes('dangerouslySetInnerHTML')).toBe(false);

    expect(groupsPageContent.includes('style={{')).toBe(false);
    expect(groupsPageContent.includes('dangerouslySetInnerHTML')).toBe(false);
  });
});
