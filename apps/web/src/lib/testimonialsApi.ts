import {
  PublicTestimonialsResponseSchema,
  type PublicTestimonialsResponse,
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
 * GET /api/v1/public/testimonials
 * Returns array of published testimonials (M12-6).
 */
export async function getPublicTestimonials(params?: {
  service?: string;
}): Promise<ApiResult<PublicTestimonialsResponse>> {
  const query = new URLSearchParams();
  if (params?.service) query.set('service', params.service);

  const qs = query.toString();
  const endpoint = qs ? `/api/v1/public/testimonials?${qs}` : '/api/v1/public/testimonials';

  try {
    const url = `${getBaseUrl()}${endpoint}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      next: {
        revalidate: 3600,
        tags: ['public-testimonials'],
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

    const parsed = PublicTestimonialsResponseSchema.safeParse(json);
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

