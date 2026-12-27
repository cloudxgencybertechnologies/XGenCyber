import { StrictMode } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext.js';
import { EnrollPage } from '../pages/EnrollPage.js';
import { AcceptInvitePage } from '../pages/AcceptInvitePage.js';
import { EnrollSetupPage } from '../pages/EnrollSetupPage.js';
import { RecoveryCodesPage } from '../pages/RecoveryCodesPage.js';
import { clearCachedCsrfToken, setOnUnauthenticated } from '../api/client.js';

describe('Admin Auth Tokens, QR Code & Recovery Acknowledgment (D3, D4, D5, D8, D10)', () => {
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

  it('setup key generation times out after 15s with error and retry button, and clicking retry triggers fresh request', async () => {
    vi.useFakeTimers();
    let enrollStartCount = 0;
    const mockFetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/admin/auth/mfa/enroll/start') {
        enrollStartCount++;
        // Promise that never resolves until we want it to
        return new Promise(() => {});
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

    expect(screen.getByText(/Generating setup key/i)).toBeTruthy();

    // Advance timers by 15 seconds
    act(() => {
      vi.advanceTimersByTime(15000);
    });

    expect(screen.queryByText(/Generating setup key/i)).toBeNull();
    expect(
      screen.getByText('Could not generate the setup key. Go back and try again.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /Retry/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Go back/i })).toBeTruthy();

    // Clicking retry resets and triggers a fresh request
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    expect(enrollStartCount).toBe(2);
    vi.useRealTimers();
  });

  it('RecoveryCodesPage renders properly inside StrictMode without losing codes', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const mockCodes = [
      '1234-5678-90ab-cdef',
      '2345-6789-0abc-def1',
    ];

    render(
      <StrictMode>
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/enroll/recovery',
              state: { codes: mockCodes },
            },
          ]}
        >
          <AuthProvider>
            <RecoveryCodesPage />
          </AuthProvider>
        </MemoryRouter>
      </StrictMode>,
    );

    await waitFor(() => {
      expect(screen.getByText('1234-5678-90ab-cdef')).toBeTruthy();
      expect(screen.getByText('2345-6789-0abc-def1')).toBeTruthy();
      expect(screen.queryByText('No recovery codes available')).toBeNull();
    });
  });

  it('renders QR code locally from URI without third-party network call (D4, D10)', async () => {
    const networkCalls: string[] = [];
    const mockFetch = vi.fn().mockImplementation((url: string) => {
      networkCalls.push(url);
      if (url === '/api/v1/admin/auth/mfa/enroll/start') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              otpauthUri: 'otpauth://totp/TestCo:alice@test.com?secret=TESTSECRET123456',
              secret: 'TESTSECRET123456',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.resolve(new Response(null, { status: 401 }));
    });
    globalThis.fetch = mockFetch;

    render(
      <MemoryRouter initialEntries={['/enroll/setup']}>
        <EnrollSetupPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTitle('MFA Authenticator QR Code')).toBeTruthy();
    });

    // Assert the QR is an inline SVG element
    const titleElement = screen.getByTitle('MFA Authenticator QR Code');
    const svg = titleElement.closest('svg');
    expect(svg).toBeTruthy();
    expect(svg?.tagName.toLowerCase()).toBe('svg');

    // Only internal API was called, zero calls to Google Charts / external QR services
    expect(networkCalls.every((url) => url.startsWith('/api/v1/'))).toBe(true);
  });

  it('token is read once and immediately removed from URL via history.replaceState (D3, D10)', async () => {
    const replaceStateSpy = vi.fn();
    window.history.replaceState = replaceStateSpy;

    // Simulate URL with token: /enroll?token=my-secret-token-12345
    window.history.pushState({}, '', '/enroll?token=my-secret-token-12345');

    render(
      <MemoryRouter initialEntries={['/enroll']}>
        <AuthProvider>
          <EnrollPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '/enroll');

    await waitFor(() => {
      expect(screen.getByLabelText(/Email address/i)).toBeTruthy();
    });
  });

  it('accept-invite token is removed from URL and validates password mismatch (D3, D6, D10)', async () => {
    const replaceStateSpy = vi.fn();
    window.history.replaceState = replaceStateSpy;

    window.history.pushState({}, '', '/accept-invite?token=invite-token-1234567890-abcdefghij');

    render(
      <MemoryRouter initialEntries={['/accept-invite']}>
        <AuthProvider>
          <AcceptInvitePage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '/accept-invite');

    // Mismatched passwords
    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: 'New Administrator' },
    });
    fireEvent.change(screen.getByLabelText(/^Create Password/i), {
      target: { value: 'PasswordOne123!' },
    });
    fireEvent.change(screen.getByLabelText(/^Confirm Password/i), {
      target: { value: 'DifferentPassword123!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Activate Account & Continue/i }));

    await waitFor(() => {
      expect(screen.getByText('Passwords do not match.')).toBeTruthy();
    });
  });

  it('registers beforeunload warning while recovery codes are unacknowledged (D5, D10)', () => {
    const addEventSpy = vi.spyOn(window, 'addEventListener');
    const removeEventSpy = vi.spyOn(window, 'removeEventListener');

    const { unmount } = render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/enroll/recovery',
            state: { codes: ['CODE-1', 'CODE-2'] },
          },
        ]}
      >
        <AuthProvider>
          <RecoveryCodesPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(addEventSpy).toHaveBeenCalledWith('beforeunload', expect.any(Function));

    // Acknowledge checkbox removes warning
    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);

    expect(removeEventSpy).toHaveBeenCalledWith('beforeunload', expect.any(Function));

    unmount();
  });

  it('expired pending_enrollment shows restart setup message and links to /enroll (D8, D10)', async () => {
    const mockFetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/admin/auth/mfa/enroll/start') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: {
                code: 'UNAUTHENTICATED',
                message: 'Pending enrollment session expired',
              },
            }),
            { status: 401, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.resolve(new Response(null, { status: 401 }));
    });
    globalThis.fetch = mockFetch;

    render(
      <MemoryRouter initialEntries={['/enroll/setup']}>
        <EnrollSetupPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Setup session expired, start again')).toBeTruthy();
    });
    expect(
      screen.getByRole('link', { name: /Restart Setup/i }).getAttribute('href'),
    ).toBe('/enroll');
  });
});
