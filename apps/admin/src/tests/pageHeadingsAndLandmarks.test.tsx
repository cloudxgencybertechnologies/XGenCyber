import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { SafeUser } from '@site/shared';
import { AppShell, AppShellContext } from '../components/layout/AppShell.js';
import { AuthContext } from '../auth/AuthContext.js';
import type { AuthContextValue } from '../auth/types.js';
import * as client from '../api/client.js';

import { LoginPage } from '../pages/LoginPage.js';
import { EnrollPage } from '../pages/EnrollPage.js';
import { EnrollSetupPage } from '../pages/EnrollSetupPage.js';
import { RecoveryCodesPage } from '../pages/RecoveryCodesPage.js';
import { AcceptInvitePage } from '../pages/AcceptInvitePage.js';
import { DashboardPage } from '../pages/DashboardPage.js';
import { ServicesPage } from '../pages/ServicesPage.js';
import { ServiceFormPage } from '../pages/ServiceFormPage.js';
import { GroupsPage } from '../pages/GroupsPage.js';
import { LeadsPage } from '../pages/LeadsPage.js';
import { LeadDetailPage } from '../pages/LeadDetailPage.js';
import { SettingsListPage } from '../pages/SettingsListPage.js';
import { SettingsEditorPage } from '../pages/SettingsEditorPage.js';
import { TeamPage } from '../pages/TeamPage.js';
import { FaqsPage } from '../pages/FaqsPage.js';
import { UsersPage } from '../pages/UsersPage.js';
import { AuditLogsPage } from '../pages/AuditLogsPage.js';
import { ProfilePage } from '../pages/ProfilePage.js';
import { NotFoundPage } from '../pages/NotFoundPage.js';

type RouteEntry = NonNullable<React.ComponentProps<typeof MemoryRouter>['initialEntries']>[number];

const mockUser: SafeUser = {
  id: 'usr_test123',
  email: 'admin@example.com',
  name: 'Admin User',
  role: 'admin',
  isActive: true,
  lastLoginAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockAuthContext: AuthContextValue = {
  status: 'authenticated',
  user: mockUser,
  sessionExpired: false,
  sessionExpiredMessage: null,
  errorMessage: null,
  login: vi.fn(),
  verifyMfa: vi.fn(),
  logout: vi.fn(),
  clearSessionExpired: vi.fn(),
  retryCheckAuth: vi.fn(),
  setPendingEnrollment: vi.fn(),
  setAuthenticatedUser: vi.fn(),
  resetPendingMfa: vi.fn(),
};

function renderInShell(ui: React.ReactElement, initialPath: RouteEntry = '/') {
  return render(
    <AuthContext.Provider value={mockAuthContext}>
      <AppShellContext.Provider value={true}>
        <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
      </AppShellContext.Provider>
    </AuthContext.Provider>
  );
}

function renderPublic(ui: React.ReactElement, initialPath: RouteEntry = '/') {
  const publicAuth: AuthContextValue = { ...mockAuthContext, status: 'anonymous', user: null };
  return render(
    <AuthContext.Provider value={publicAuth}>
      <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
    </AuthContext.Provider>
  );
}

describe('Accessibility: Landmarks & Single Primary Heading (ITEM C, WCAG 2.1 AA)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();

    vi.spyOn(client, 'getDashboard').mockResolvedValue({
      data: { newLeads: 0, leadsLast30Days: 0, servicesByStatus: { published: 0, draft: 0 }, recentAudit: [] },
    } as unknown as Awaited<ReturnType<typeof client.getDashboard>>);
    vi.spyOn(client, 'listServices').mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
    } as unknown as Awaited<ReturnType<typeof client.listServices>>);
    vi.spyOn(client, 'listGroups').mockResolvedValue({ data: [] } as unknown as Awaited<ReturnType<typeof client.listGroups>>);
    vi.spyOn(client, 'listLeads').mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
    } as unknown as Awaited<ReturnType<typeof client.listLeads>>);
    vi.spyOn(client, 'getLead').mockResolvedValue({
      data: {
        id: '60d5ec49f1b2c8b1f8e4e1a1',
        name: 'Jane Doe',
        email: 'jane@example.com',
        serviceInterest: 'sec-audit',
        status: 'new',
        createdAt: '2026-03-01T00:00:00Z',
        updatedAt: '2026-03-01T00:00:00Z',
        expiresAt: '2026-06-01T00:00:00Z',
        consent: { at: '2026-03-01T00:00:00Z', textVersion: 'v1' },
        notes: [],
      },
      etag: 'W/"lead-1"',
    } as unknown as Awaited<ReturnType<typeof client.getLead>>);
    vi.spyOn(client, 'getSetting').mockResolvedValue({
      data: { key: 'site.social', value: { twitter: 'https://twitter.com/test' } },
      etag: 'W/"setting-1"',
    } as unknown as Awaited<ReturnType<typeof client.getSetting>>);
    vi.spyOn(client, 'listTeam').mockResolvedValue({ data: [] } as unknown as Awaited<ReturnType<typeof client.listTeam>>);
    vi.spyOn(client, 'listFaqs').mockResolvedValue({ data: [] } as unknown as Awaited<ReturnType<typeof client.listFaqs>>);
    vi.spyOn(client, 'listUsers').mockResolvedValue({ users: [] } as unknown as Awaited<ReturnType<typeof client.listUsers>>);
    vi.spyOn(client, 'listAuditLogs').mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 20, totalPages: 1 },
    } as unknown as Awaited<ReturnType<typeof client.listAuditLogs>>);
    vi.spyOn(client, 'listSessions').mockResolvedValue({ sessions: [] } as unknown as Awaited<ReturnType<typeof client.listSessions>>);
  });

  describe('Landmarks Structure in AppShell', () => {
    it('provides main landmark, labelled navigation, and skip to main content link', () => {
      render(
        <AuthContext.Provider value={mockAuthContext}>
          <MemoryRouter initialEntries={['/dashboard']}>
            <AppShell />
          </MemoryRouter>
        </AuthContext.Provider>
      );

      const skipLink = screen.getByRole('link', { name: /skip to main content/i });
      expect(skipLink.getAttribute('href')).toBe('#main-content');
      const mainLandmark = screen.getByRole('main');
      expect(mainLandmark.getAttribute('id')).toBe('main-content');
      expect(screen.getAllByRole('navigation', { name: /main/i }).length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Primary Headings: Exactly one <h1> per screen', () => {
    it('LoginPage has exactly one h1', () => {
      const { container } = renderPublic(<LoginPage />);
      const h1 = container.querySelector('h1');
      expect(container.querySelectorAll('h1').length).toBe(1);
      expect(h1?.textContent?.trim()).toMatch(/admin/i);
    });

    it('EnrollPage has exactly one h1', () => {
      const { container } = renderPublic(<EnrollPage />);
      const h1 = container.querySelector('h1');
      expect(container.querySelectorAll('h1').length).toBe(1);
      expect(h1?.textContent?.trim()).toBe('Set Up Two-Factor Authentication');
    });

    it('EnrollSetupPage has exactly one h1', () => {
      const { container } = renderPublic(<EnrollSetupPage />);
      const h1 = container.querySelector('h1');
      expect(container.querySelectorAll('h1').length).toBe(1);
      expect(h1?.textContent?.trim()).toBe('Scan Two-Factor QR Code');
    });

    it('RecoveryCodesPage has exactly one h1', () => {
      const { container } = renderPublic(<RecoveryCodesPage />, {
        pathname: '/enroll/recovery',
        state: { codes: ['CODE-1', 'CODE-2'] },
      });
      const h1 = container.querySelector('h1');
      expect(container.querySelectorAll('h1').length).toBe(1);
      expect(h1?.textContent?.trim()).toBe('Save Your Backup Recovery Codes');
    });

    it('AcceptInvitePage has exactly one h1', () => {
      const { container } = renderPublic(
        <Routes>
          <Route path="/accept-invite" element={<AcceptInvitePage />} />
        </Routes>,
        '/accept-invite?token=valid-invite-token'
      );
      const h1 = container.querySelector('h1');
      expect(container.querySelectorAll('h1').length).toBe(1);
      expect(h1?.textContent?.trim()).toBe('Accept Administrator Invitation');
    });

    it('DashboardPage has exactly one h1', async () => {
      const { container } = renderInShell(<DashboardPage />);
      const h1 = await screen.findByRole('heading', { level: 1, name: 'Dashboard' });
      expect(h1).toBeTruthy();
      expect(container.querySelectorAll('h1').length).toBe(1);
    });

    it('ServicesPage has exactly one h1', async () => {
      const { container } = renderInShell(<ServicesPage />);
      const h1 = await screen.findByRole('heading', { level: 1, name: 'Services' });
      expect(h1).toBeTruthy();
      expect(container.querySelectorAll('h1').length).toBe(1);
    });

    it('ServiceFormPage (create mode) has exactly one h1', async () => {
      const { container } = renderInShell(<ServiceFormPage mode="create" />);
      const h1 = await screen.findByRole('heading', { level: 1, name: 'Create Service' });
      expect(h1).toBeTruthy();
      expect(container.querySelectorAll('h1').length).toBe(1);
    });

    it('GroupsPage has exactly one h1', async () => {
      const { container } = renderInShell(<GroupsPage />);
      const h1 = await screen.findByRole('heading', { level: 1, name: 'Service Groups' });
      expect(h1).toBeTruthy();
      expect(container.querySelectorAll('h1').length).toBe(1);
    });

    it('LeadsPage has exactly one h1', async () => {
      const { container } = renderInShell(<LeadsPage />);
      const h1 = await screen.findByRole('heading', { level: 1, name: 'Leads Inbox' });
      expect(h1).toBeTruthy();
      expect(container.querySelectorAll('h1').length).toBe(1);
    });

    it('LeadDetailPage has exactly one h1', async () => {
      const { container } = renderInShell(
        <Routes>
          <Route path="/leads/:id" element={<LeadDetailPage />} />
        </Routes>,
        '/leads/60d5ec49f1b2c8b1f8e4e1a1'
      );
      const h1 = await screen.findByRole('heading', { level: 1, name: 'Jane Doe' });
      expect(h1).toBeTruthy();
      expect(container.querySelectorAll('h1').length).toBe(1);
    });

    it('SettingsListPage has exactly one h1', async () => {
      const { container } = renderInShell(<SettingsListPage />);
      const h1 = await screen.findByRole('heading', { level: 1, name: 'Content Settings' });
      expect(h1).toBeTruthy();
      expect(container.querySelectorAll('h1').length).toBe(1);
    });

    it('SettingsEditorPage has exactly one h1', async () => {
      const { container } = renderInShell(
        <Routes>
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>,
        '/settings/site.social'
      );
      const h1 = await screen.findByRole('heading', { level: 1 });
      expect(h1).toBeTruthy();
      expect(container.querySelectorAll('h1').length).toBe(1);
    });

    it('TeamPage has exactly one h1', async () => {
      const { container } = renderInShell(<TeamPage />);
      const h1 = await screen.findByRole('heading', { level: 1, name: 'Team' });
      expect(h1).toBeTruthy();
      expect(container.querySelectorAll('h1').length).toBe(1);
    });

    it('FaqsPage has exactly one h1', async () => {
      const { container } = renderInShell(<FaqsPage />);
      const h1 = await screen.findByRole('heading', { level: 1, name: 'FAQ' });
      expect(h1).toBeTruthy();
      expect(container.querySelectorAll('h1').length).toBe(1);
    });

    it('UsersPage has exactly one h1', async () => {
      const { container } = renderInShell(<UsersPage />);
      const h1 = await screen.findByRole('heading', { level: 1, name: 'Users' });
      expect(h1).toBeTruthy();
      expect(container.querySelectorAll('h1').length).toBe(1);
    });

    it('AuditLogsPage has exactly one h1', async () => {
      const { container } = renderInShell(<AuditLogsPage />);
      const h1 = await screen.findByRole('heading', { level: 1, name: 'Audit Log' });
      expect(h1).toBeTruthy();
      expect(container.querySelectorAll('h1').length).toBe(1);
    });

    it('ProfilePage has exactly one h1', async () => {
      const { container } = renderInShell(<ProfilePage />);
      const h1 = await screen.findByRole('heading', { level: 1, name: 'Account Security & Profile' });
      expect(h1).toBeTruthy();
      expect(container.querySelectorAll('h1').length).toBe(1);
    });

    it('NotFoundPage has exactly one h1', () => {
      const { container } = renderPublic(<NotFoundPage />);
      const h1 = container.querySelector('h1');
      expect(container.querySelectorAll('h1').length).toBe(1);
      expect(h1?.textContent?.trim()).toBe('404');
    });
  });
});
