import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext.js';
import { LoginPage } from '../pages/LoginPage.js';
import { EnrollSetupPage } from '../pages/EnrollSetupPage.js';
import { clearCachedCsrfToken, setOnUnauthenticated } from '../api/client.js';

describe('Admin Auth Security Invariants & MFA Code Validation (D2, D10)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearCachedCsrfToken();
    setOnUnauthenticated(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('accepts both 6-digit TOTP and 16-character recovery codes in login MFA step (D2, D10)', async () => {
    let verifiedCode = '';
    const mockFetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url === '/api/v1/admin/auth/me') {
        return Promise.resolve(
          new Response(
            JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'No session' } }),
            { status: 401, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url === '/api/v1/admin/auth/login') {
        return Promise.resolve(
          new Response(JSON.stringify({ stage: 'pending_mfa' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url === '/api/v1/admin/auth/mfa/verify') {
        const body = JSON.parse(init?.body as string);
        verifiedCode = body.code;
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              user: {
                id: '64f1a2b3c4d5e6f7a8b9c0d1',
                email: 'admin@example.com',
                name: 'Admin User',
                role: 'admin',
                isActive: true,
                lastLoginAt: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unexpected url: ${url}`));
    });
    globalThis.fetch = mockFetch;

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Email address/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'admin@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'SecretPassword123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    // Land on MFA step
    await waitFor(() => {
      expect(screen.getByLabelText(/Authentication Code/i)).toBeTruthy();
    });

    // 1. Submit invalid code format (5 digits)
    fireEvent.change(screen.getByLabelText(/Authentication Code/i), {
      target: { value: '12345' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Verify MFA Code/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Must be a 6-digit TOTP code or a valid 16-character recovery code.'),
      ).toBeTruthy();
    });

    // 2. Submit 16-character Crockford recovery code
    fireEvent.change(screen.getByLabelText(/Authentication Code/i), {
      target: { value: 'ABCD-1234-EFGH-5678' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Verify MFA Code/i }));

    await waitFor(() => {
      expect(verifiedCode).toBe('ABCD-1234-EFGH-5678');
    });
  });

  it('security invariants: zero secrets logged, zero storage writes, zero inline styles (D10)', async () => {
    const sensitiveSecret = 'SUPER_SENSITIVE_MFA_SECRET_987654321';
    const sensitiveCode = 'RECOVERY_CODE_1234';

    const logSpy = vi.spyOn(console, 'log');
    const infoSpy = vi.spyOn(console, 'info');
    const warnSpy = vi.spyOn(console, 'warn');
    const errorSpy = vi.spyOn(console, 'error');

    const storageSetItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          otpauthUri: `otpauth://totp/Acme:admin@test.com?secret=${sensitiveSecret}`,
          secret: sensitiveSecret,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const { container } = render(
      <MemoryRouter initialEntries={['/enroll/setup']}>
        <EnrollSetupPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Scan Two-Factor QR Code/i)).toBeTruthy();
    });

    // Check storage was NEVER called with secrets
    expect(storageSetItemSpy).not.toHaveBeenCalled();

    // Check console logs never contain the secret
    const allConsoleCalls = [
      ...logSpy.mock.calls,
      ...infoSpy.mock.calls,
      ...warnSpy.mock.calls,
      ...errorSpy.mock.calls,
    ].flat().join(' ');

    expect(allConsoleCalls).not.toContain(sensitiveSecret);
    expect(allConsoleCalls).not.toContain(sensitiveCode);

    // Check no inline styles style={{
    const elementsWithInlineStyle = container.querySelectorAll('[style]');
    expect(elementsWithInlineStyle.length).toBe(0);
  });
});
