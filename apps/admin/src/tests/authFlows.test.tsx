import { StrictMode } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext.js';
import { RequireStage } from '../auth/RequireStage.js';
import { EnrollPage } from '../pages/EnrollPage.js';
import { EnrollSetupPage } from '../pages/EnrollSetupPage.js';
import { RecoveryCodesPage } from '../pages/RecoveryCodesPage.js';
import { LoginPage } from '../pages/LoginPage.js';
import {
  clearCachedCsrfToken,
  setOnUnauthenticated,
} from '../api/client.js';

describe('Admin Auth Screens & Security Integration Tests (D10)', () => {
  const originalFetch = globalThis.fetch;
  const originalReplaceState = window.history.replaceState;

  beforeEach(() => {
    clearCachedCsrfToken();
    setOnUnauthenticated(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    window.history.replaceState = originalReplaceState;
  });

  it('enroll initiate -> setup -> confirm -> recovery -> dashboard happy path (D10)', async () => {
    const mockRecoveryCodes = [
      'ABCD-1234-EFGH-5678',
      'BCDE-2345-FGHI-6789',
      'CDEF-3456-GHIJ-7890',
      'DEFG-4567-HIJK-8901',
      'EFGH-5678-IJKL-9012',
      'FGHI-6789-JKLM-0123',
      'GHIJ-7890-KLMN-1234',
      'HIJK-8901-LMNO-2345',
      'IJKL-9012-MNOP-3456',
      'JKLM-0123-NOPQ-4567',
    ];

    let isEnrolled = false;

    const mockFetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      // 1. Initial auth check
      if (url === '/api/v1/admin/auth/me' && init?.method !== 'GET') {
        return Promise.resolve(new Response(null, { status: 401 }));
      }
      if (url === '/api/v1/admin/auth/me') {
        if (isEnrolled) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                id: '64f1a2b3c4d5e6f7a8b9c0d1',
                email: 'admin@example.com',
                name: 'Test Admin',
                role: 'admin',
                isActive: true,
                lastLoginAt: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            ),
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'No session' } }),
            { status: 401, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      // 2. enrollInitiate
      if (url === '/api/v1/admin/auth/mfa/enroll/initiate') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              stage: 'pending_enrollment',
              mfaEnrollmentRequired: true,
            }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
        );
      }

      // 3. enrollStart
      if (url === '/api/v1/admin/auth/mfa/enroll/start') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              otpauthUri: 'otpauth://totp/Acme:admin@example.com?secret=JBSWY3DPEHPK3PXP',
              secret: 'JBSWY3DPEHPK3PXP',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      // 4. enrollConfirm
      if (url === '/api/v1/admin/auth/mfa/enroll/confirm') {
        isEnrolled = true;
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              recoveryCodes: mockRecoveryCodes,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      return Promise.reject(new Error(`Unexpected fetch URL: ${url}`));
    });
    globalThis.fetch = mockFetch;

    render(
      <MemoryRouter initialEntries={['/enroll']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/enroll" element={<EnrollPage />} />
            <Route element={<RequireStage stage="pending_enrollment" />}>
              <Route path="/enroll/setup" element={<EnrollSetupPage />} />
              <Route path="/enroll/recovery" element={<RecoveryCodesPage />} />
            </Route>
            <Route path="/dashboard" element={<div data-testid="dashboard">Dashboard Welcome</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );

    // Step 1: Fill /enroll form
    await waitFor(() => {
      expect(screen.getByLabelText(/Email address/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'admin@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'ValidAdminPass123!' },
    });
    fireEvent.change(screen.getByLabelText(/One-Time Enrollment Token/i), {
      target: { value: 'initial-setup-token-1234567890' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Verify and Continue/i }));

    // Step 2: Land on /enroll/setup, assert QR code and secret
    await waitFor(() => {
      expect(screen.getByText(/Scan Two-Factor QR Code/i)).toBeTruthy();
    });

    // Monospace secret displayed
    await waitFor(() => {
      expect(screen.getByText(/JBSW Y3DP EHPK 3PXP/i)).toBeTruthy();
    });

    // Confirm with 6-digit code
    fireEvent.change(screen.getByLabelText(/Enter 6-digit Code/i), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm and Activate/i }));

    // Step 3: Land on /enroll/recovery, assert recovery codes list
    await waitFor(() => {
      expect(screen.getByText(/Save Your Backup Recovery Codes/i)).toBeTruthy();
    });
    expect(screen.getByText('ABCD-1234-EFGH-5678')).toBeTruthy();

    // Continue is initially disabled
    const continueBtn = screen.getByRole('button', { name: /Continue to Dashboard/i });
    expect(continueBtn.hasAttribute('disabled')).toBe(true);

    // Check mandatory acknowledgement box
    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(continueBtn.hasAttribute('disabled')).toBe(false);

    // Click Continue -> calls GET /me, lands on dashboard
    fireEvent.click(continueBtn);

    await waitFor(() => {
      expect(screen.getByTestId('dashboard')).toBeTruthy();
    });
  });

  it('setup calls enroll/start exactly once under StrictMode (D4, D10)', async () => {
    let enrollStartCount = 0;
    const mockFetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/admin/auth/mfa/enroll/start') {
        enrollStartCount++;
        return Promise.resolve(
          new Response(
            JSON.stringify({
              otpauthUri: 'otpauth://totp/Acme:admin@example.com?secret=JBSWY3DPEHPK3PXP',
              secret: 'JBSWY3DPEHPK3PXP',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.resolve(new Response(null, { status: 401 }));
    });
    globalThis.fetch = mockFetch;

    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/enroll/setup']}>
          <EnrollSetupPage />
        </MemoryRouter>
      </StrictMode>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Scan Two-Factor QR Code/i)).toBeTruthy();
    });

    // In StrictMode, mount effect fires twice, but startedRef guards it to exactly 1 API call
    expect(enrollStartCount).toBe(1);
  });

  it('under StrictMode with delayed fetch, loading ends, QR code and secret appear, and enroll/start is called exactly once', async () => {
    let enrollStartCount = 0;
    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      if (url === '/api/v1/admin/auth/mfa/enroll/start') {
        enrollStartCount++;
        // Delayed resolution simulating network latency
        await new Promise((resolve) => setTimeout(resolve, 50));
        return new Response(
          JSON.stringify({
            otpauthUri: 'otpauth://totp/Acme:admin@example.com?secret=JBSWY3DPEHPK3PXP',
            secret: 'JBSWY3DPEHPK3PXP',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(null, { status: 401 });
    });
    globalThis.fetch = mockFetch;

    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/enroll/setup']}>
          <EnrollSetupPage />
        </MemoryRouter>
      </StrictMode>,
    );

    // Initial state: loading indicator is displayed
    expect(screen.getByText(/Generating setup key/i)).toBeTruthy();

    // After resolution: loading ends, QR code appears, and secret appears
    await waitFor(
      () => {
        expect(screen.queryByText(/Generating setup key/i)).toBeNull();
        expect(screen.getByTitle('MFA Authenticator QR Code')).toBeTruthy();
        expect(screen.getByText(/JBSW Y3DP EHPK 3PXP/i)).toBeTruthy();
      },
      { timeout: 2000 },
    );

    expect(enrollStartCount).toBe(1);
  });
});

