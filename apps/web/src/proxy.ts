import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { buildCsp } from './lib/csp';
import { shouldAllowTurnstile } from './lib/routes';
import { webEnv } from './config/env';

/**
 * Next.js 16 Proxy convention for request interception and security headers.
 * Generates a per-request cryptographically secure 16-byte base64 nonce,
 * injects it into downstream request headers for Server Components,
 * applies strict CSP and security headers, and ensures x-nonce never leaks into response headers.
 */
export function proxy(request: NextRequest): NextResponse {
  // 16 random bytes from crypto.getRandomValues, base64 (not a UUID derivative)
  const nonceBytes = new Uint8Array(16);
  crypto.getRandomValues(nonceBytes);
  const nonce = Buffer.from(nonceBytes).toString('base64');

  const isDev = process.env.NODE_ENV !== 'production';

  if (!webEnv.NEXT_PUBLIC_API_URL) {
    throw new Error('NEXT_PUBLIC_API_URL is missing');
  }
  const apiOrigin = new URL(webEnv.NEXT_PUBLIC_API_URL).origin;

  const allowTurnstile = shouldAllowTurnstile(request.nextUrl.pathname);
  const csp = buildCsp({ nonce, isDev, apiOrigin, allowTurnstile });

  // Pass nonce downstream to Server Components via request headers
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  // x-nonce is a REQUEST header only and MUST NEVER appear in a response
  response.headers.delete('x-nonce');

  // Security headers
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()');
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');

  if (process.env.NODE_ENV === 'production') {
    response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  }

  return response;
}

export const config = {
  matcher: [
    // Exclude static assets, image optimization, and metadata files
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|\\.well-known/security\\.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
