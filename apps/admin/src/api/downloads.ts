import {
  AdminDownloadListResponseSchema,
  AdminDownloadDetailResponseSchema,
  CreateDownloadSchema,
  UpdateDownloadSchema,
  type Download,
  type CreateDownload,
  type UpdateDownload,
  type DownloadCategory,
  type DownloadStatus,
  type AdminDownloadListResponse,
} from '@site/shared';
import { apiFetch, SuccessResponseSchema, type SuccessResponse } from './core.js';

export async function listDownloads(
  params?: { category?: DownloadCategory; status?: DownloadStatus },
  signal?: AbortSignal,
): Promise<AdminDownloadListResponse> {
  const query = new URLSearchParams();
  if (params?.category) query.set('category', params.category);
  if (params?.status) query.set('status', params.status);
  const qs = query.toString();
  const url = qs ? `/api/v1/admin/downloads?${qs}` : '/api/v1/admin/downloads';

  const result = await apiFetch(url, AdminDownloadListResponseSchema, {
    method: 'GET',
    signal,
  });
  return result.data;
}

export async function getDownload(
  id: string,
  signal?: AbortSignal,
): Promise<Download> {
  const result = await apiFetch(
    `/api/v1/admin/downloads/${encodeURIComponent(id)}`,
    AdminDownloadDetailResponseSchema,
    { method: 'GET', signal },
  );
  return result.data.data;
}

export async function createDownload(body: CreateDownload): Promise<Download> {
  CreateDownloadSchema.parse(body);
  const result = await apiFetch(
    '/api/v1/admin/downloads',
    AdminDownloadDetailResponseSchema,
    {
      method: 'POST',
      body,
    },
  );
  return result.data.data;
}

export async function updateDownload(
  id: string,
  body: UpdateDownload,
): Promise<Download> {
  UpdateDownloadSchema.parse(body);
  const result = await apiFetch(
    `/api/v1/admin/downloads/${encodeURIComponent(id)}`,
    AdminDownloadDetailResponseSchema,
    {
      method: 'PATCH',
      body,
    },
  );
  return result.data.data;
}

export async function uploadDownloadFile(
  id: string,
  file: File,
): Promise<Download> {
  const formData = new FormData();
  formData.append('file', file, file.name);

  const result = await apiFetch(
    `/api/v1/admin/downloads/${encodeURIComponent(id)}/file`,
    AdminDownloadDetailResponseSchema,
    {
      method: 'POST',
      body: formData,
    },
  );
  return result.data.data;
}

export async function publishDownload(id: string): Promise<Download> {
  const result = await apiFetch(
    `/api/v1/admin/downloads/${encodeURIComponent(id)}/publish`,
    AdminDownloadDetailResponseSchema,
    {
      method: 'POST',
    },
  );
  return result.data.data;
}

export async function unpublishDownload(id: string): Promise<Download> {
  const result = await apiFetch(
    `/api/v1/admin/downloads/${encodeURIComponent(id)}/unpublish`,
    AdminDownloadDetailResponseSchema,
    {
      method: 'POST',
    },
  );
  return result.data.data;
}

export async function deleteDownload(id: string): Promise<SuccessResponse> {
  const result = await apiFetch(
    `/api/v1/admin/downloads/${encodeURIComponent(id)}`,
    SuccessResponseSchema,
    {
      method: 'DELETE',
    },
  );
  return result.data;
}

