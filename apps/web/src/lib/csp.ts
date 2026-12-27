export interface BuildCspOptions {
  nonce: string;
  isDev: boolean;
  apiOrigin: string;
  allowTurnstile?: boolean;
}

/**
 * Builds the strict Content Security Policy header for the web application.
 *
 * Directives:
 * - default-src 'self'
 * - script-src 'self' 'nonce-<nonce>' 'strict-dynamic' (dev adds 'unsafe-eval'; allowTurnstile adds https://challenges.cloudflare.com)
 * - style-src 'self' 'nonce-<nonce>'
 * - img-src 'self' data:
 * - font-src 'self'
 * - connect-src 'self' <apiOrigin: scheme+host+port only>
 * - frame-src https://challenges.cloudflare.com (when allowTurnstile is true)
 * - frame-ancestors 'none'
 * - object-src 'none'
 * - base-uri 'self'
 * - form-action 'self'
 */
export function buildCsp({ nonce, isDev, apiOrigin, allowTurnstile = false }: BuildCspOptions): string {
  let cleanOrigin = apiOrigin;
  try {
    cleanOrigin = new URL(apiOrigin).origin;
  } catch {
    // If not a parseable URL, use as is
  }

  let scriptDirectives = isDev
    ? `'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval'`
    : `'self' 'nonce-${nonce}' 'strict-dynamic'`;

  if (allowTurnstile) {
    scriptDirectives += ' https://challenges.cloudflare.com';
  }

  const directives: string[] = [
    `default-src 'self'`,
    `script-src ${scriptDirectives}`,
    `style-src 'self' 'nonce-${nonce}'`,
    `img-src 'self' data:`,
    `font-src 'self'`,
    `connect-src 'self' ${cleanOrigin}`,
    `frame-ancestors 'none'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
  ];

  if (allowTurnstile) {
    directives.push('frame-src https://challenges.cloudflare.com');
  }

  return directives.join('; ');
}
