import type { Response } from 'express';
import type { Env } from '../config/env.js';

export const SESSION_TOKEN_REGEX = /^[A-Za-z0-9_-]{43}$/;

/**
 * Validates that an incoming cookie value matches the exact format of a
 * 256-bit (32 bytes) base64url random token (43 characters).
 * Prevents unnecessary database queries on malformed inputs.
 */
export function isValidSessionToken(token: string): boolean {
  return SESSION_TOKEN_REGEX.test(token);
}

/**
 * Computes the cookie name:
 * Uses __Host- prefix in production per RFC 6265bis (SEC-007).
 * Uses plain name in development/test since localhost over plain HTTP rejects __Host-.
 */
export function getSessionCookieName(env: Env): string {
  return env.NODE_ENV === 'production'
    ? `__Host-${env.SESSION_COOKIE_NAME}`
    : env.SESSION_COOKIE_NAME;
}

export interface SessionCookieOptions {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'strict';
  path: string;
  maxAge?: number;
}

/**
 * Computes unified, immutable cookie options ensuring identical security flags
 * between setting and clearing cookies.
 */
export function getCookieOptions(env: Env, maxAgeMs?: number): SessionCookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    ...(maxAgeMs !== undefined ? { maxAge: maxAgeMs } : {}),
  };
}

/**
 * Sets the session cookie on the response with hardened flags (SEC-007).
 */
export function setSessionCookie(
  res: Response,
  token: string,
  env: Env,
  maxAgeMs = 8 * 60 * 60 * 1000, // default 8 hours absolute timeout
): void {
  const cookieName = getSessionCookieName(env);
  const options = getCookieOptions(env, maxAgeMs);
  res.cookie(cookieName, token, options);
}

/**
 * Clears the session cookie using identical name and attributes.
 */
export function clearSessionCookie(res: Response, env: Env): void {
  const cookieName = getSessionCookieName(env);
  const options = getCookieOptions(env);
  res.clearCookie(cookieName, options);
}
