import {
  z,
  PublicDownloadItemSchema,
  type PublicDownloadItem,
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
 * GET /api/v1/public/downloads
 * Returns list of published downloads with files (M12-3.3).
 */
export async function getPublicDownloads(): Promise<
  ApiResult<PublicDownloadItem[]>
> {
  const endpoint = '/api/v1/public/downloads';
  try {
    const url = `${getBaseUrl()}${endpoint}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      next: {
        revalidate: 3600,
        tags: ['public-downloads'],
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

    const schema = z.array(PublicDownloadItemSchema);
    const parsed = schema.safeParse(json.data);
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
