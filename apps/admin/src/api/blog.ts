import {
  AdminPostListResponseSchema,
  AdminPostDetailResponseSchema,
  CreatePostSchema,
  UpdatePostSchema,
  type Post,
  type CreatePost,
  type UpdatePost,
  type BlogCategory,
  type PostStatus,
  type AdminPostListResponse,
} from '@site/shared';
import { apiFetch, SuccessResponseSchema, type SuccessResponse } from './core.js';

export async function listPosts(
  params?: { category?: BlogCategory; status?: PostStatus; search?: string },
  signal?: AbortSignal,
): Promise<AdminPostListResponse> {
  const query = new URLSearchParams();
  if (params?.category) query.set('category', params.category);
  if (params?.status) query.set('status', params.status);
  if (params?.search) query.set('search', params.search);

  const qs = query.toString();
  const url = qs ? `/api/v1/admin/blog?${qs}` : '/api/v1/admin/blog';

  const result = await apiFetch(url, AdminPostListResponseSchema, {
    method: 'GET',
    signal,
  });
  return result.data;
}

export async function getPost(id: string, signal?: AbortSignal): Promise<Post> {
  const result = await apiFetch(
    `/api/v1/admin/blog/${encodeURIComponent(id)}`,
    AdminPostDetailResponseSchema,
    { method: 'GET', signal },
  );
  return result.data.data;
}

export async function createPost(body: CreatePost): Promise<Post> {
  CreatePostSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/blog', AdminPostDetailResponseSchema, {
    method: 'POST',
    body,
  });
  return result.data.data;
}

export async function updatePost(id: string, body: UpdatePost): Promise<Post> {
  UpdatePostSchema.parse(body);
  const result = await apiFetch(
    `/api/v1/admin/blog/${encodeURIComponent(id)}`,
    AdminPostDetailResponseSchema,
    {
      method: 'PATCH',
      body,
    },
  );
  return result.data.data;
}

export async function uploadPostCover(id: string, file: File, alt: string): Promise<Post> {
  const formData = new FormData();
  formData.append('file', file, file.name);
  formData.append('alt', alt);

  const result = await apiFetch(
    `/api/v1/admin/blog/${encodeURIComponent(id)}/cover?alt=${encodeURIComponent(alt)}`,
    AdminPostDetailResponseSchema,
    {
      method: 'POST',
      body: formData,
    },
  );
  return result.data.data;
}

export async function deletePostCover(id: string): Promise<Post> {
  const result = await apiFetch(
    `/api/v1/admin/blog/${encodeURIComponent(id)}/cover`,
    AdminPostDetailResponseSchema,
    {
      method: 'DELETE',
    },
  );
  return result.data.data;
}

export async function publishPost(id: string): Promise<Post> {
  const result = await apiFetch(
    `/api/v1/admin/blog/${encodeURIComponent(id)}/publish`,
    AdminPostDetailResponseSchema,
    {
      method: 'POST',
    },
  );
  return result.data.data;
}

export async function unpublishPost(id: string): Promise<Post> {
  const result = await apiFetch(
    `/api/v1/admin/blog/${encodeURIComponent(id)}/unpublish`,
    AdminPostDetailResponseSchema,
    {
      method: 'POST',
    },
  );
  return result.data.data;
}

export async function deletePost(id: string): Promise<SuccessResponse> {
  const result = await apiFetch(
    `/api/v1/admin/blog/${encodeURIComponent(id)}`,
    SuccessResponseSchema,
    {
      method: 'DELETE',
    },
  );
  return result.data;
}

