import { SettingKeySchema, type SettingKey, z } from '@site/shared';
import { apiFetch, formatIfMatch, ApiError } from './core.js';

export const SettingItemSchema = z.strictObject({
  key: SettingKeySchema,
  value: z.unknown(),
  revision: z.number().int().min(0),
  corrupted: z.literal(true).optional(),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});
export type SettingItem = z.infer<typeof SettingItemSchema>;

export const SettingDetailResponseSchema = z.strictObject({
  data: SettingItemSchema,
});
export type SettingDetailResponse = z.infer<typeof SettingDetailResponseSchema>;

export type GetSettingResult =
  | { status: 'found'; data: SettingItem; etag: number | null }
  | { status: 'missing'; data: null; etag: null };

/**
 * GET /api/v1/admin/settings/:key
 * Fetches single setting detail and revision ETag.
 * Returns { status: 'missing', data: null, etag: null } on 404 NOT_FOUND.
 */
export async function getSetting(
  key: SettingKey,
  signal?: AbortSignal,
): Promise<GetSettingResult> {
  try {
    const result = await apiFetch(
      `/api/v1/admin/settings/${encodeURIComponent(key)}`,
      SettingDetailResponseSchema,
      {
        method: 'GET',
        signal,
      },
    );
    return {
      status: 'found',
      data: result.data.data,
      etag: result.etag,
    };
  } catch (err: unknown) {
    if (err instanceof ApiError && err.status === 404) {
      return {
        status: 'missing',
        data: null,
        etag: null,
      };
    }
    throw err;
  }
}

/**
 * PUT /api/v1/admin/settings/:key
 * Upserts or conditionally updates a setting.
 * Sends If-Match header with quoted revision only if revision is provided.
 */
export async function updateSetting(
  key: SettingKey,
  value: unknown,
  revision?: number,
): Promise<{ data: SettingItem; revision: number; etag: number | null }> {
  const headers: Record<string, string> = {};
  if (typeof revision === 'number') {
    headers['If-Match'] = formatIfMatch(revision);
  }
  const result = await apiFetch(
    `/api/v1/admin/settings/${encodeURIComponent(key)}`,
    SettingDetailResponseSchema,
    {
      method: 'PUT',
      headers,
      body: value,
    },
  );
  return {
    data: result.data.data,
    revision: result.data.data.revision,
    etag: result.etag,
  };
}
