import {
  PublicGalleryResponseSchema,
  type PublicGalleryResponse,
} from '@site/shared';
import { webEnv } from '../config/env';
import { logApiWarn } from './log';

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: 'not_found' | 'unavailable' };

function getBaseUrl(): string {
  return process.env['API_INTERNAL_URL'] || webEnv.API_INTERNAL_URL;
}

/**
 * GET /api/v1/public/gallery
 * Returns published gallery items, categories and pagination info (M12-9).
 */
export async function getPublicGallery(params?: {
  page?: number;
  category?: string;
}): Promise<ApiResult<PublicGalleryResponse>> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.category) query.set('category', params.category);

  const qs = query.toString();
  const endpoint = qs ? `/api/v1/public/gallery?${qs}` : '/api/v1/public/gallery';

  try {
    const url = `${getBaseUrl()}${endpoint}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      next: {
        revalidate: 3600,
        tags: ['public-gallery'],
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

    const parsed = PublicGalleryResponseSchema.safeParse(json);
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

