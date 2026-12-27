import React from 'react';
import NextLink, { type LinkProps as NextLinkProps } from 'next/link';
import type { UrlObject } from 'node:url';
import { shouldAllowTurnstile } from '../lib/routes';

export interface AppLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, keyof NextLinkProps>,
    NextLinkProps {
  children?: React.ReactNode;
}

export function extractPathname(href: string | UrlObject): string {
  if (typeof href === 'object' && href !== null) {
    return href.pathname ?? '';
  }
  const str = String(href);
  const withoutQuery = str.split('?')[0] ?? '';
  const withoutHash = withoutQuery.split('#')[0] ?? '';
  return withoutHash;
}

export function toHrefString(href: string | UrlObject): string {
  if (typeof href === 'string') return href;
  let res = href.pathname ?? '';
  if (href.query) {
    if (typeof href.query === 'string') {
      res += `?${href.query}`;
    } else {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(href.query)) {
        if (v !== undefined && v !== null) {
          if (Array.isArray(v)) {
            v.forEach((item) => params.append(k, String(item)));
          } else {
            params.set(k, String(v));
          }
        }
      }
      const qStr = params.toString();
      if (qStr) res += `?${qStr}`;
    }
  }
  if (href.hash) {
    res += href.hash.startsWith('#') ? href.hash : `#${href.hash}`;
  }
  return res;
}

/**
 * AppLink renders a standard <a href> (full document reload) when navigating to a route
 * that requires Cloudflare Turnstile according to shouldAllowTurnstile from routes.ts
 * (/contact and /services/<slug>). This ensures the browser loads the page with the
 * correct per-document Content Security Policy (frame-src challenges.cloudflare.com).
 * For all other routes, it uses Next.js client-side navigation (next/link).
 */
export const AppLink = React.forwardRef<HTMLAnchorElement, AppLinkProps>(function AppLink(
  { href, children, ...props },
  ref,
) {
  const pathname = extractPathname(href);
  const needsFullDocumentLoad = shouldAllowTurnstile(pathname);

  if (needsFullDocumentLoad) {
    const rawHref = toHrefString(href);
    return (
      <a ref={ref} href={rawHref} {...props}>
        {children}
      </a>
    );
  }

  return (
    <NextLink ref={ref} href={href} {...props}>
      {children}
    </NextLink>
  );
});

AppLink.displayName = 'AppLink';

export default AppLink;
