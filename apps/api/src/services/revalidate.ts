import crypto from 'node:crypto';
import { SlugSchema } from '@site/shared';
import type { Env } from '../config/env.js';
import { logger } from '../lib/logger.js';

import type { SettingKey, FaqScope } from '@site/shared';

export interface RevalidationClient {
  revalidate(paths: string[]): Promise<void>;
}

/**
 * Builds revalidation paths for a service: '/', '/services', and '/services/<slug>'.
 * Validates slug with SlugSchema; throws if invalid (D6).
 */
export function buildServiceRevalidationPaths(slug: string): string[] {
  const parsedSlug = SlugSchema.parse(slug);
  return ['/', '/services', `/services/${parsedSlug}`];
}

/**
 * Builds revalidation paths for group changes: '/' and '/services'.
 */
export function buildGroupRevalidationPaths(): string[] {
  return ['/', '/services'];
}

/**
 * Builds revalidation paths for settings changes (D8).
 */
export function buildSettingRevalidationPaths(key: SettingKey): string[] {
  if (key.startsWith('home.')) {
    return ['/'];
  }
  if (key === 'company.story') {
    return ['/company'];
  }
  if (key === 'site.contact') {
    return ['/', '/contact'];
  }
  if (key === 'site.social') {
    return ['/', '/contact', '/company'];
  }
  if (key === 'site.notifications') {
    return [];
  }
  return [];
}

/**
 * Builds revalidation paths for team changes: '/company' (D8).
 */
export function buildTeamRevalidationPaths(): string[] {
  return ['/company'];
}

/**
 * Builds revalidation paths for FAQ changes based on scope (D8).
 */
export function buildFaqRevalidationPaths(scope: FaqScope, previousScope?: FaqScope): string[] {
  const scopeMap: Record<FaqScope, string> = {
    home: '/',
    company: '/company',
    contact: '/contact',
  };
  const paths = new Set<string>();
  if (scope in scopeMap) {
    paths.add(scopeMap[scope]);
  }
  if (previousScope && previousScope in scopeMap) {
    paths.add(scopeMap[previousScope]);
  }
  return Array.from(paths);
}

/**
 * Builds revalidation paths for download changes: '/', '/downloads', and '/sitemap.xml' (M12-3.3).
 */
export function buildDownloadRevalidationPaths(): string[] {
  return ['/', '/downloads', '/sitemap.xml'];
}

/**
 * Builds revalidation paths for blog post changes: '/', '/blog', '/sitemap.xml', and optionally '/blog/<slug>' (M12-4).
 */
export function buildBlogRevalidationPaths(slug?: string): string[] {
  const paths = ['/', '/blog', '/sitemap.xml'];
  if (slug) {
    paths.push(`/blog/${slug}`);
  }
  return paths;
}

/**
 * Builds revalidation paths for newsroom changes: '/', '/newsroom', and '/sitemap.xml' (M12-5).
 */
export function buildNewsroomRevalidationPaths(): string[] {
  return ['/', '/newsroom', '/sitemap.xml'];
}

/**
 * Builds revalidation paths for testimonial changes: '/', '/testimonials', and '/sitemap.xml' (M12-6).
 */
export function buildTestimonialRevalidationPaths(): string[] {
  return ['/', '/testimonials', '/sitemap.xml'];
}

/**
 * Builds revalidation paths for gallery changes: '/', '/gallery', and '/sitemap.xml' (M12-9).
 */
export function buildGalleryRevalidationPaths(): string[] {
  return ['/', '/gallery', '/sitemap.xml'];
}

/**
 * Creates the revalidation webhook client (D6).
 * Signs payload via HMAC-SHA256(secret, `${timestamp}.${body}`).
 * Attaches headers: X-Signature and X-Timestamp (unix seconds).
 * Uses AbortSignal.timeout(5000).
 * Never throws to the caller; errors are logged without disclosing secrets.
 */
export function createRevalidationClient(
  env: Env,
  fetchFn?: typeof fetch,
): RevalidationClient {
  const customFetch = fetchFn || fetch;

  return {
    async revalidate(paths: string[]): Promise<void> {
      try {
        if (!paths || paths.length === 0) return;

        const timestamp = Math.floor(Date.now() / 1000).toString();
        const body = JSON.stringify({ paths });
        const signature = crypto
          .createHmac('sha256', env.REVALIDATE_SECRET)
          .update(`${timestamp}.${body}`)
          .digest('hex');

        const response = await customFetch(env.REVALIDATE_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Signature': signature,
            'X-Timestamp': timestamp,
          },
          body,
          signal: AbortSignal.timeout(5000),
        });

        if (!response.ok) {
          logger.warn(
            { status: response.status, pathsCount: paths.length },
            'Revalidation webhook returned non-2xx status',
          );
        }
      } catch (err: unknown) {
        // Never throw; log error without leaking secrets (D6)
        logger.error({ err, pathCount: paths.length }, 'Failed to dispatch revalidation webhook');
      }
    },
  };
}
