import { describe, it, expect, vi } from 'vitest';
import type { Response } from 'express';
import {
  isValidSessionToken,
  getSessionCookieName,
  getCookieOptions,
  setSessionCookie,
  clearSessionCookie,
} from '../lib/cookie.js';
import { mockTestEnv } from './testEnv.js';
import crypto from 'node:crypto';

describe('Unified Session Cookie Helpers (SEC-007, M4 Correction 6)', () => {
  it('validates 43-character base64url 256-bit session token format', () => {
    // Generate valid 256-bit token
    const validToken = crypto.randomBytes(32).toString('base64url');
    expect(validToken.length).toBe(43);
    expect(isValidSessionToken(validToken)).toBe(true);

    // Invalid lengths or characters
    expect(isValidSessionToken('')).toBe(false);
    expect(isValidSessionToken('short')).toBe(false);
    expect(isValidSessionToken(crypto.randomBytes(16).toString('base64url'))).toBe(false); // 22 chars
    expect(isValidSessionToken(validToken + 'a')).toBe(false); // 44 chars
    expect(isValidSessionToken(validToken.slice(0, 42))).toBe(false); // 42 chars
    expect(isValidSessionToken(validToken.replace(/./, '+'))).toBe(false); // base64 '+' not base64url
    expect(isValidSessionToken(validToken.replace(/./, '/'))).toBe(false); // base64 '/' not base64url
    expect(isValidSessionToken(validToken.replace(/./, '='))).toBe(false); // '=' padding not valid
  });

  it('computes cookie name with __Host- prefix in production and plain name in dev/test', () => {
    const devEnv = { ...mockTestEnv, NODE_ENV: 'development' as const, SESSION_COOKIE_NAME: 'sid' };
    expect(getSessionCookieName(devEnv)).toBe('sid');

    const testEnv = { ...mockTestEnv, NODE_ENV: 'test' as const, SESSION_COOKIE_NAME: 'sid' };
    expect(getSessionCookieName(testEnv)).toBe('sid');

    const prodEnv = { ...mockTestEnv, NODE_ENV: 'production' as const, SESSION_COOKIE_NAME: 'sid' };
    expect(getSessionCookieName(prodEnv)).toBe('__Host-sid');
  });

  it('provides identical security options between set and clear', () => {
    const prodEnv = { ...mockTestEnv, NODE_ENV: 'production' as const };
    const setOptions = getCookieOptions(prodEnv, 3600000);
    const clearOptions = getCookieOptions(prodEnv);

    expect(setOptions.httpOnly).toBe(true);
    expect(setOptions.secure).toBe(true);
    expect(setOptions.sameSite).toBe('strict');
    expect(setOptions.path).toBe('/');
    expect(setOptions.maxAge).toBe(3600000);

    expect(clearOptions.httpOnly).toBe(true);
    expect(clearOptions.secure).toBe(true);
    expect(clearOptions.sameSite).toBe('strict');
    expect(clearOptions.path).toBe('/');
    expect(clearOptions.maxAge).toBeUndefined();
  });

  it('setSessionCookie calls res.cookie with correct name and flags', () => {
    const token = crypto.randomBytes(32).toString('base64url');
    const cookieMock = vi.fn();
    const res = { cookie: cookieMock } as unknown as Response;

    setSessionCookie(res, token, mockTestEnv, 1800000);

    expect(cookieMock).toHaveBeenCalledWith('sid', token, {
      httpOnly: true,
      secure: false, // test env
      sameSite: 'strict',
      path: '/',
      maxAge: 1800000,
    });
  });

  it('clearSessionCookie calls res.clearCookie with identical name and flags', () => {
    const clearCookieMock = vi.fn();
    const res = { clearCookie: clearCookieMock } as unknown as Response;

    clearSessionCookie(res, mockTestEnv);

    expect(clearCookieMock).toHaveBeenCalledWith('sid', {
      httpOnly: true,
      secure: false,
      sameSite: 'strict',
      path: '/',
    });
  });
});
