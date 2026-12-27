import {
  z,
  AdminNewsItemListResponseSchema,
  AdminNewsItemDetailResponseSchema,
  CreateNewsItemSchema,
  UpdateNewsItemSchema,
  type NewsItem,
  type CreateNewsItemInput,
  type UpdateNewsItemInput,
  type NewsCategory,
  type NewsStatus,
  type AdminNewsItemListResponse,
} from '@site/shared';
import { apiFetch } from './core.js';

export async function listNewsItems(
  params?: { category?: NewsCategory; status?: NewsStatus; search?: string },
  signal?: AbortSignal,
): Promise<AdminNewsItemListResponse> {
  const query = new URLSearchParams();
  if (params?.category) query.set('category', params.category);
  if (params?.status) query.set('status', params.status);
  if (params?.search) query.set('search', params.search);

  const qs = query.toString();
  const url = qs ? `/api/v1/admin/newsroom?${qs}` : '/api/v1/admin/newsroom';

  const result = await apiFetch(url, AdminNewsItemListResponseSchema, {
    method: 'GET',
    signal,
  });
  return result.data;
}

export async function getNewsItem(id: string, signal?: AbortSignal): Promise<NewsItem> {
  const result = await apiFetch(
    `/api/v1/admin/newsroom/${encodeURIComponent(id)}`,
    AdminNewsItemDetailResponseSchema,
    { method: 'GET', signal },
  );
  return result.data.data;
}

export async function createNewsItem(body: CreateNewsItemInput): Promise<NewsItem> {
  CreateNewsItemSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/newsroom', AdminNewsItemDetailResponseSchema, {
    method: 'POST',
    body,
  });
  return result.data.data;
}

export async function updateNewsItem(id: string, body: UpdateNewsItemInput): Promise<NewsItem> {
  UpdateNewsItemSchema.parse(body);
  const result = await apiFetch(
    `/api/v1/admin/newsroom/${encodeURIComponent(id)}`,
    AdminNewsItemDetailResponseSchema,
    {
      method: 'PUT',
      body,
    },
  );
  return result.data.data;
}

export async function publishNewsItem(id: string): Promise<NewsItem> {
  const result = await apiFetch(
    `/api/v1/admin/newsroom/${encodeURIComponent(id)}/publish`,
    AdminNewsItemDetailResponseSchema,
    {
      method: 'POST',
    },
  );
  return result.data.data;
}

export async function unpublishNewsItem(id: string): Promise<NewsItem> {
  const result = await apiFetch(
    `/api/v1/admin/newsroom/${encodeURIComponent(id)}/unpublish`,
    AdminNewsItemDetailResponseSchema,
    {
      method: 'POST',
    },
  );
  return result.data.data;
}

export const NewsroomDeleteResponseSchema = z.object({
  success: z.boolean().optional(),
  data: z.object({ success: z.boolean().optional() }).optional(),
});

export async function deleteNewsItem(id: string): Promise<unknown> {
  const result = await apiFetch(
    `/api/v1/admin/newsroom/${encodeURIComponent(id)}`,
    NewsroomDeleteResponseSchema,
    {
      method: 'DELETE',
    },
  );
  return result.data;
}
