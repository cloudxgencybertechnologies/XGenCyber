
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell.js';
import { ComingSoonPage } from '../pages/ComingSoonPage.js';
import { AuthContext } from '../auth/AuthContext.js';
import type { SafeUser } from '@site/shared';
import type { AuthContextValue } from '../auth/types.js';

const mockUser: SafeUser = {
  id: '64f1a2b3c4d5e6f7a8b9c0d1',
  email: 'admin@example.com',
  name: 'Admin User',
  role: 'admin',
  isActive: true,
  lastLoginAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

function renderWithAuth(
  initialPath = '/dashboard',
  authOverrides: Partial<AuthContextValue> = {},
) {
  const mockLogout = vi.fn().mockResolvedValue(undefined);
  const defaultAuthValue: AuthContextValue = {
    status: 'authenticated',
    user: mockUser,
    sessionExpired: false,
    sessionExpiredMessage: null,
    errorMessage: null,
    login: vi.fn().mockResolvedValue(undefined),
    verifyMfa: vi.fn().mockResolvedValue(undefined),
    logout: mockLogout,
    clearSessionExpired: vi.fn(),
    retryCheckAuth: vi.fn().mockResolvedValue(undefined),
    setPendingEnrollment: vi.fn(),
    setAuthenticatedUser: vi.fn(),
    resetPendingMfa: vi.fn(),
    ...authOverrides,
  };

  const utils = render(
    <AuthContext.Provider value={defaultAuthValue}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<div data-testid="dashboard-content">Dashboard Content</div>} />
            <Route path="/services" element={<ComingSoonPage title="Services" />} />
            <Route path="/groups" element={<ComingSoonPage title="Groups" />} />
            <Route path="/leads" element={<ComingSoonPage title="Leads" />} />
            <Route path="/settings" element={<ComingSoonPage title="Content" />} />
            <Route path="/team" element={<ComingSoonPage title="Team" />} />
            <Route path="/faqs" element={<ComingSoonPage title="FAQ" />} />
            <Route path="/users" element={<ComingSoonPage title="Users" />} />
            <Route path="/audit-logs" element={<div data-testid="audit-content">Audit Content</div>} />
            <Route path="/profile" element={<div data-testid="profile-content">Profile Content</div>} />
          </Route>
          <Route path="/login" element={<div data-testid="login-page">Login Page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );

  return { ...utils, mockLogout };
}

describe('AppShell Layout & Navigation (D2, D3, D9)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders all 10 navigation links and marks the active link with aria-current="page"', () => {
    renderWithAuth('/dashboard');

    // Landmarks
    const navs = screen.getAllByRole('navigation', { name: 'Main' });
    expect(navs.length).toBeGreaterThanOrEqual(1);

    const main = screen.getByRole('main');
    expect(main).toBeTruthy();
    expect(main.id).toBe('main-content');

    // Verify all 10 links
    const expectedLabels = [
      'Dashboard',
      'Services',
      'Groups',
      'Leads',
      'Content',
      'Team',
      'FAQ',
      'Users',
      'Audit log',
      'Account',
    ];

    expectedLabels.forEach((label) => {
      const links = screen.getAllByRole('link', { name: label });
      expect(links.length).toBeGreaterThanOrEqual(1);
    });

    // Check active link on /dashboard
    const activeDashboardLinks = screen.getAllByRole('link', { name: 'Dashboard' });
    const activeOne = activeDashboardLinks.find((l) => l.getAttribute('aria-current') === 'page');
    expect(activeOne).toBeTruthy();

    // Check inactive link does not have aria-current="page"
    const servicesLinks = screen.getAllByRole('link', { name: 'Services' });
    servicesLinks.forEach((link) => {
      expect(link.getAttribute('aria-current')).toBeNull();
    });
  });

  it('includes an accessible skip link to #main-content', () => {
    renderWithAuth('/dashboard');
    const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skipLink).toBeTruthy();
    expect(skipLink.getAttribute('href')).toBe('#main-content');
  });

  it('displays user email and handles Sign out in the header', async () => {
    const { mockLogout } = renderWithAuth('/dashboard');

    expect(screen.getByText('admin@example.com')).toBeTruthy();
    const signOutBtn = screen.getByRole('button', { name: 'Sign out' });
    expect(signOutBtn).toBeTruthy();

    fireEvent.click(signOutBtn);

    await waitFor(() => {
      expect(mockLogout).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('login-page')).toBeTruthy();
    });
  });

  it('handles mobile sidebar toggle, aria-expanded, Escape close, and focus return', () => {
    renderWithAuth('/dashboard');

    const toggleBtn = screen.getByRole('button', { name: 'Toggle navigation menu' });
    expect(toggleBtn).toBeTruthy();
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');

    // Open mobile sidebar
    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');

    // Drawer should have Close button
    const closeBtn = screen.getByRole('button', { name: 'Close navigation menu' });
    expect(closeBtn).toBeTruthy();

    // Focus toggleBtn to check focus return
    const focusSpy = vi.spyOn(toggleBtn, 'focus');

    // Press Escape to close
    fireEvent.keyDown(window, { key: 'Escape' });

    // Drawer closed
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(focusSpy).toHaveBeenCalled();
  });

  it('routes unbuilt screens to ComingSoonPage with the AppShell preserved', () => {
    renderWithAuth('/services');

    // Shell header and landmarks are present
    expect(screen.getByText('admin@example.com')).toBeTruthy();
    expect(screen.getByRole('main')).toBeTruthy();

    // Coming soon content is rendered
    expect(screen.getByRole('heading', { level: 1, name: 'Services' })).toBeTruthy();
    expect(screen.getByText('Coming Soon')).toBeTruthy();

    // Active link is now Services
    const servicesLinks = screen.getAllByRole('link', { name: 'Services' });
    const activeServicesLink = servicesLinks.find((l) => l.getAttribute('aria-current') === 'page');
    expect(activeServicesLink).toBeTruthy();
  });

  it('enforces 44px minimum touch targets on interactive controls', () => {
    renderWithAuth('/dashboard');

    const signOutBtn = screen.getByRole('button', { name: 'Sign out' });
    expect(signOutBtn.className).toContain('min-h-[44px]');

    const toggleBtn = screen.getByRole('button', { name: 'Toggle navigation menu' });
    expect(toggleBtn.className).toContain('min-h-[44px]');

    const navLinks = screen.getAllByRole('link', { name: 'Dashboard' });
    navLinks.forEach((link) => {
      expect(link.className).toContain('min-h-[44px]');
    });
  });
});
