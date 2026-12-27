import { describe, it, expect, vi } from 'vitest';
import {
  CloudflareCaptchaVerifier,
  CaptchaUnavailableError,
} from '../services/captcha.js';
import { logger } from '../lib/logger.js';

describe('Milestone M5 — Turnstile Verifier (ITEM D)', () => {
  const secretKey = '0x4AAAAAAATestSecretKey123';
  const testToken = 'token_abc123xyz_super_secret_user_token';
  const webOrigin = 'https://www.example.com';

  it('success=true outside production returns { ok: true } and ignores hostname', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, hostname: 'other-domain.com' }), { status: 200 }),
    );

    const verifier = new CloudflareCaptchaVerifier({
      secretKey,
      timeoutMs: 5000,
      nodeEnv: 'development',
      webOrigin,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const result = await verifier.verify(testToken);
    expect(result).toEqual({ ok: true });
  });

  it('success=true in production returns { ok: true } when hostname matches WEB_ORIGIN hostname', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, hostname: 'www.example.com' }), { status: 200 }),
    );

    const verifier = new CloudflareCaptchaVerifier({
      secretKey,
      timeoutMs: 5000,
      nodeEnv: 'production',
      webOrigin,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const result = await verifier.verify(testToken);
    expect(result).toEqual({ ok: true });
  });

  it('success=true in production returns { ok: false } when hostname does not match WEB_ORIGIN hostname', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, hostname: 'malicious-phishing.com' }), { status: 200 }),
    );

    const verifier = new CloudflareCaptchaVerifier({
      secretKey,
      timeoutMs: 5000,
      nodeEnv: 'production',
      webOrigin,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const result = await verifier.verify(testToken);
    expect(result).toEqual({ ok: false });
  });

  it('success=true in production returns { ok: false } when hostname is missing', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );

    const verifier = new CloudflareCaptchaVerifier({
      secretKey,
      timeoutMs: 5000,
      nodeEnv: 'production',
      webOrigin,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const result = await verifier.verify(testToken);
    expect(result).toEqual({ ok: false });
  });

  const unavailableCodes = [
    'missing-input-secret',
    'invalid-input-secret',
    'internal-error',
    'bad-request',
  ];

  for (const code of unavailableCodes) {
    it(`success=false with error code '${code}' throws CaptchaUnavailableError`, async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: false, 'error-codes': [code] }), { status: 200 }),
      );

      const verifier = new CloudflareCaptchaVerifier({
        secretKey,
        timeoutMs: 5000,
        nodeEnv: 'development',
        webOrigin,
        fetchImpl: mockFetch as unknown as typeof fetch,
      });

      await expect(verifier.verify(testToken)).rejects.toThrow(CaptchaUnavailableError);
    });
  }

  const rejectedCodes = [
    'missing-input-response',
    'invalid-input-response',
    'timeout-or-duplicate',
    'some-arbitrary-client-error-code',
  ];

  for (const code of rejectedCodes) {
    it(`success=false with error code '${code}' returns { ok: false }`, async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: false, 'error-codes': [code] }), { status: 200 }),
      );

      const verifier = new CloudflareCaptchaVerifier({
        secretKey,
        timeoutMs: 5000,
        nodeEnv: 'development',
        webOrigin,
        fetchImpl: mockFetch as unknown as typeof fetch,
      });

      const result = await verifier.verify(testToken);
      expect(result).toEqual({ ok: false });
    });
  }

  it('the request body has exactly the keys secret and response (D7: no remoteip)', async () => {
    let capturedBody = '';
    const mockFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      capturedBody = init?.body as string;
      return Promise.resolve(new Response(JSON.stringify({ success: true }), { status: 200 }));
    });

    const verifier = new CloudflareCaptchaVerifier({
      secretKey,
      timeoutMs: 5000,
      nodeEnv: 'development',
      webOrigin,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    await verifier.verify(testToken);

    const parsed = JSON.parse(capturedBody);
    expect(Object.keys(parsed).sort()).toEqual(['response', 'secret'].sort());
    expect(parsed.secret).toBe(secretKey);
    expect(parsed.response).toBe(testToken);
  });

  it('log capture contains neither token nor secret when error is logged', async () => {
    let capturedLogs = '';
    const spyError = vi.spyOn(logger, 'error').mockImplementation((...args: unknown[]) => {
      capturedLogs += JSON.stringify(args);
    });

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: false, 'error-codes': ['invalid-input-secret'] }), { status: 200 }),
    );

    const verifier = new CloudflareCaptchaVerifier({
      secretKey: 'SUPER_CONFIDENTIAL_SECRET_12345',
      timeoutMs: 5000,
      nodeEnv: 'development',
      webOrigin,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    await expect(verifier.verify('SUPER_SECRET_CLIENT_TOKEN_99999')).rejects.toThrow(
      CaptchaUnavailableError,
    );

    expect(capturedLogs).not.toContain('SUPER_CONFIDENTIAL_SECRET_12345');
    expect(capturedLogs).not.toContain('SUPER_SECRET_CLIENT_TOKEN_99999');
    expect(capturedLogs).toContain('invalid-input-secret');

    spyError.mockRestore();
  });

  it('the timeout path throws CaptchaUnavailableError', async () => {
    const mockFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        if (init?.signal) {
          init.signal.addEventListener('abort', () => {
            const err = new Error('Timeout');
            err.name = 'TimeoutError';
            reject(err);
          });
        }
      });
    });

    const verifier = new CloudflareCaptchaVerifier({
      secretKey,
      timeoutMs: 10,
      nodeEnv: 'development',
      webOrigin,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    await expect(verifier.verify(testToken)).rejects.toThrow(CaptchaUnavailableError);
  });

  it('unparseable body throws CaptchaUnavailableError', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response('not-valid-json<html/>', { status: 502 }),
    );

    const verifier = new CloudflareCaptchaVerifier({
      secretKey,
      timeoutMs: 5000,
      nodeEnv: 'development',
      webOrigin,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    await expect(verifier.verify(testToken)).rejects.toThrow(CaptchaUnavailableError);
  });
});
