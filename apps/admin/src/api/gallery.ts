import {
  AdminGalleryItemListResponseSchema,
  AdminGalleryItemDetailResponseSchema,
  CreateGalleryItemSchema,
  UpdateGalleryItemSchema,
  type GalleryItem,
  type CreateGalleryItem,
  type UpdateGalleryItem,
  type GalleryCategory,
  type GalleryStatus,
  type AdminGalleryItemListResponse,
} from '@site/shared';
import { apiFetch, SuccessResponseSchema, type SuccessResponse } from './core.js';

export async function listGalleryItems(
  params?: { status?: GalleryStatus; category?: GalleryCategory; search?: string },
  signal?: AbortSignal,
): Promise<AdminGalleryItemListResponse> {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);
  if (params?.category) query.set('category', params.category);
  if (params?.search) query.set('search', params.search);

  const qs = query.toString();
  const url = qs ? `/api/v1/admin/gallery?${qs}` : '/api/v1/admin/gallery';

  const result = await apiFetch(url, AdminGalleryItemListResponseSchema, {
    method: 'GET',
    signal,
  });
  return result.data;
}

export async function getGalleryItem(id: string, signal?: AbortSignal): Promise<GalleryItem> {
  const result = await apiFetch(
    `/api/v1/admin/gallery/${encodeURIComponent(id)}`,
    AdminGalleryItemDetailResponseSchema,
    { method: 'GET', signal },
  );
  return result.data.data;
}

export async function createGalleryItem(body: CreateGalleryItem): Promise<GalleryItem> {
  CreateGalleryItemSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/gallery', AdminGalleryItemDetailResponseSchema, {
    method: 'POST',
    body,
  });
  return result.data.data;
}

export async function updateGalleryItem(
  id: string,
  body: UpdateGalleryItem,
): Promise<GalleryItem> {
  UpdateGalleryItemSchema.parse(body);
  const result = await apiFetch(
    `/api/v1/admin/gallery/${encodeURIComponent(id)}`,
    AdminGalleryItemDetailResponseSchema,
    {
      method: 'PATCH',
      body,
    },
  );
  return result.data.data;
}

export async function uploadGalleryItemImage(
  id: string,
  file: File,
  alt?: string,
): Promise<GalleryItem> {
  const formData = new FormData();
  formData.append('file', file, file.name);
  if (alt) formData.append('alt', alt);

  const qs = alt ? `?alt=${encodeURIComponent(alt)}` : '';
  const result = await apiFetch(
    `/api/v1/admin/gallery/${encodeURIComponent(id)}/image${qs}`,
    AdminGalleryItemDetailResponseSchema,
    {
      method: 'POST',
      body: formData,
    },
  );
  return result.data.data;
}

export async function deleteGalleryItemImage(id: string): Promise<GalleryItem> {
  const result = await apiFetch(
    `/api/v1/admin/gallery/${encodeURIComponent(id)}/image`,
    AdminGalleryItemDetailResponseSchema,
    {
      method: 'DELETE',
    },
  );
  return result.data.data;
}

export async function publishGalleryItem(id: string): Promise<GalleryItem> {
  const result = await apiFetch(
    `/api/v1/admin/gallery/${encodeURIComponent(id)}/publish`,
    AdminGalleryItemDetailResponseSchema,
    {
      method: 'POST',
    },
  );
  return result.data.data;
}

export async function unpublishGalleryItem(id: string): Promise<GalleryItem> {
  const result = await apiFetch(
    `/api/v1/admin/gallery/${encodeURIComponent(id)}/unpublish`,
    AdminGalleryItemDetailResponseSchema,
    {
      method: 'POST',
    },
  );
  return result.data.data;
}

export async function deleteGalleryItem(id: string): Promise<SuccessResponse> {
  const result = await apiFetch(
    `/api/v1/admin/gallery/${encodeURIComponent(id)}`,
    SuccessResponseSchema,
    {
      method: 'DELETE',
    },
  );
  return result.data;
}

