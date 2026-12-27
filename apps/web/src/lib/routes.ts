const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SERVICES_PREFIX = '/services/';

/**
 * Pure route path matcher for conditional Turnstile CSP allowance.
 *
 * Requirements (D1):
 * - Exact match only on the pathname as provided by request.nextUrl.pathname.
 * - No decodeURIComponent, no path.normalize, no node:path import, no toLowerCase.
 * - Return true ONLY for:
 *   1. "/contact"
 *   2. "/services/<slug>" where slug matches ^[a-z0-9]+(?:-[a-z0-9]+)*$ and length <= 100.
 * - Fail closed (returns false for all other inputs).
 */
export function shouldAllowTurnstile(pathname: string): boolean {
  if (pathname === '/contact') {
    return true;
  }

  if (pathname.startsWith(SERVICES_PREFIX)) {
    const slug = pathname.slice(SERVICES_PREFIX.length);
    if (slug.length > 0 && slug.length <= 100 && SLUG_REGEX.test(slug)) {
      return true;
    }
  }

  return false;
}
