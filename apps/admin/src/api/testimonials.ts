import {
  z,
  AdminTestimonialListResponseSchema,
  AdminTestimonialDetailResponseSchema,
  CreateTestimonialSchema,
  UpdateTestimonialSchema,
  type AdminTestimonial,
  type CreateTestimonialInput,
  type UpdateTestimonialInput,
  type TestimonialStatus,
  type AdminTestimonialListResponse,
} from '@site/shared';
import { apiFetch } from './core.js';

export async function listTestimonials(
  params?: { status?: TestimonialStatus; search?: string },
  signal?: AbortSignal,
): Promise<AdminTestimonialListResponse> {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);
  if (params?.search) query.set('search', params.search);

  const qs = query.toString();
  const url = qs ? `/api/v1/admin/testimonials?${qs}` : '/api/v1/admin/testimonials';

  const result = await apiFetch(url, AdminTestimonialListResponseSchema, {
    method: 'GET',
    signal,
  });
  return result.data;
}

export async function getTestimonial(id: string, signal?: AbortSignal): Promise<AdminTestimonial> {
  const result = await apiFetch(
    `/api/v1/admin/testimonials/${encodeURIComponent(id)}`,
    AdminTestimonialDetailResponseSchema,
    { method: 'GET', signal },
  );
  return result.data.data;
}

export async function createTestimonial(body: CreateTestimonialInput): Promise<AdminTestimonial> {
  CreateTestimonialSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/testimonials', AdminTestimonialDetailResponseSchema, {
    method: 'POST',
    body,
  });
  return result.data.data;
}

export async function updateTestimonial(
  id: string,
  body: UpdateTestimonialInput,
): Promise<AdminTestimonial> {
  UpdateTestimonialSchema.parse(body);
  const result = await apiFetch(
    `/api/v1/admin/testimonials/${encodeURIComponent(id)}`,
    AdminTestimonialDetailResponseSchema,
    {
      method: 'PATCH',
      body,
    },
  );
  return result.data.data;
}

export async function publishTestimonial(id: string): Promise<AdminTestimonial> {
  const result = await apiFetch(
    `/api/v1/admin/testimonials/${encodeURIComponent(id)}/publish`,
    AdminTestimonialDetailResponseSchema,
    {
      method: 'POST',
    },
  );
  return result.data.data;
}

export async function unpublishTestimonial(id: string): Promise<AdminTestimonial> {
  const result = await apiFetch(
    `/api/v1/admin/testimonials/${encodeURIComponent(id)}/unpublish`,
    AdminTestimonialDetailResponseSchema,
    {
      method: 'POST',
    },
  );
  return result.data.data;
}

export const TestimonialDeleteResponseSchema = z.object({
  success: z.boolean().optional(),
  data: z.object({ success: z.boolean().optional() }).optional(),
});

export async function deleteTestimonial(id: string): Promise<unknown> {
  const result = await apiFetch(
    `/api/v1/admin/testimonials/${encodeURIComponent(id)}`,
    TestimonialDeleteResponseSchema,
    {
      method: 'DELETE',
    },
  );
  return result.data;
}

