import {
  PublicPostCardSchema,
  PublicPostDetailSchema,
  type PublicPostCard,
  type PublicPostDetail,
  z,
} from '@site/shared';
import { webEnv } from '../config/env';
import { logApiWarn } from './log';

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: 'not_found' | 'unavailable' };

export interface PublicBlogListResult {
  data: PublicPostCard[];
  total: number;
  page: number;
  totalPages: number;
}

const PublicBlogListResponseSchema = z.strictObject({
  data: z.array(PublicPostCardSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  totalPages: z.number().int().positive(),
});

function getBaseUrl(): string {
  return process.env['API_INTERNAL_URL'] || webEnv.API_INTERNAL_URL;
}

/**
 * GET /api/v1/public/blog
 * Returns paginated list of published blog post cards (M12-4).
 */
export async function getPublicBlogPosts(params?: {
  page?: number;
  category?: string;
  tag?: string;
}): Promise<ApiResult<PublicBlogListResult>> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', params.page.toString());
  if (params?.category) query.set('category', params.category);
  if (params?.tag) query.set('tag', params.tag);

  const qs = query.toString();
  const endpoint = qs ? `/api/v1/public/blog?${qs}` : '/api/v1/public/blog';

  try {
    const url = `${getBaseUrl()}${endpoint}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      next: {
        revalidate: 3600,
        tags: ['public-blog'],
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      logApiWarn(endpoint, `HTTP_${response.status}`);
      if (response.status === 404) {
        return { ok: false, reason: 'not_found' };
      }
      return { ok: false, reason: 'unavailable' };
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      logApiWarn(endpoint, 'InvalidJson');
      return { ok: false, reason: 'unavailable' };
    }

    const parsed = PublicBlogListResponseSchema.safeParse(json);
    if (!parsed.success) {
      logApiWarn(endpoint, 'SchemaValidationError');
      return { ok: false, reason: 'unavailable' };
    }

    return { ok: true, data: parsed.data };
  } catch (err: unknown) {
    const errorName = err instanceof Error ? err.name : 'UnknownError';
    logApiWarn(endpoint, errorName);
    return { ok: false, reason: 'unavailable' };
  }
}

/**
 * GET /api/v1/public/blog/:slug
 * Returns detail of a published blog post by slug (M12-4).
 */
export async function getPublicBlogPostBySlug(
  slug: string,
): Promise<ApiResult<PublicPostDetail>> {
  const endpoint = `/api/v1/public/blog/${slug}`;

  try {
    const url = `${getBaseUrl()}${endpoint}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      next: {
        revalidate: 3600,
        tags: ['public-blog'],
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      logApiWarn(endpoint, `HTTP_${response.status}`);
      if (response.status === 404) {
        return { ok: false, reason: 'not_found' };
      }
      return { ok: false, reason: 'unavailable' };
    }

    let json: { data?: unknown };
    try {
      json = (await response.json()) as { data?: unknown };
    } catch {
      logApiWarn(endpoint, 'InvalidJson');
      return { ok: false, reason: 'unavailable' };
    }

    const parsed = PublicPostDetailSchema.safeParse(json.data);
    if (!parsed.success) {
      logApiWarn(endpoint, 'SchemaValidationError');
      return { ok: false, reason: 'unavailable' };
    }

    return { ok: true, data: parsed.data };
  } catch (err: unknown) {
    const errorName = err instanceof Error ? err.name : 'UnknownError';
    logApiWarn(endpoint, errorName);
    return { ok: false, reason: 'unavailable' };
  }
}

