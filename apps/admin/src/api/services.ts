import {
  AdminServiceListItemSchema,
  AdminServicesQuerySchema,
  AdminServiceDetailSchema,
  CreateServiceSchema,
  UpdateServiceSchema,
  ReorderServicesRequestSchema,
  type AdminServicesQuery,
  type AdminServiceDetail,
  type CreateService,
  type UpdateService,
  type ReorderServicesRequest,
  z,
} from '@site/shared';
import { apiFetch, formatIfMatch, SuccessResponseSchema } from './core.js';

export const ListServicesResponseSchema = z.strictObject({
  data: z.array(AdminServiceListItemSchema),
  meta: z.strictObject({
    total: z.number().int().min(0),
    page: z.number().int().min(1),
    limit: z.number().int().min(1),
  }),
});
export type ListServicesResponse = z.infer<typeof ListServicesResponseSchema>;

/**
 * GET /api/v1/admin/services
 * Lists services with filters (status, category, q) and pagination.
 */
export async function listServices(
  query?: AdminServicesQuery,
  signal?: AbortSignal,
): Promise<ListServicesResponse> {
  const searchParams = new URLSearchParams();
  if (query) {
    AdminServicesQuerySchema.parse(query);
    if (query.status) searchParams.set('status', query.status);
    if (query.category) searchParams.set('category', query.category);
    if (query.q && query.q.trim()) searchParams.set('q', query.q.trim());
    if (query.page && query.page > 0) searchParams.set('page', String(query.page));
    if (query.limit && query.limit > 0) searchParams.set('limit', String(query.limit));
  }
  const qs = searchParams.toString();
  const endpoint = `/api/v1/admin/services${qs ? `?${qs}` : ''}`;
  const result = await apiFetch(endpoint, ListServicesResponseSchema, {
    method: 'GET',
    signal,
  });
  return result.data;
}

export const ServiceDetailResponseSchema = z.strictObject({
  data: AdminServiceDetailSchema,
});
export type ServiceDetailResponse = z.infer<typeof ServiceDetailResponseSchema>;

/**
 * GET /api/v1/admin/services/:id
 * Fetches a single service detail and its concurrency ETag revision.
 */
export async function getService(
  id: string,
  signal?: AbortSignal,
): Promise<{ data: AdminServiceDetail; etag: number | null }> {
  const result = await apiFetch(
    `/api/v1/admin/services/${encodeURIComponent(id)}`,
    ServiceDetailResponseSchema,
    {
      method: 'GET',
      signal,
    },
  );
  return {
    data: result.data.data,
    etag: result.etag,
  };
}

/**
 * POST /api/v1/admin/services
 * Creates a new service in draft status. Revision starts at 0.
 */
export async function createService(
  body: CreateService,
): Promise<{ data: AdminServiceDetail; revision: number; etag: number | null }> {
  CreateServiceSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/services', ServiceDetailResponseSchema, {
    method: 'POST',
    body,
  });
  return {
    data: result.data.data,
    revision: result.data.data.revision,
    etag: result.etag,
  };
}

/**
 * PATCH /api/v1/admin/services/:id
 * Updates a service. Sends If-Match with formatted revision.
 */
export async function updateService(
  id: string,
  revision: number,
  body: UpdateService,
): Promise<{ data: AdminServiceDetail; revision: number; etag: number | null }> {
  UpdateServiceSchema.parse(body);
  const result = await apiFetch(
    `/api/v1/admin/services/${encodeURIComponent(id)}`,
    ServiceDetailResponseSchema,
    {
      method: 'PATCH',
      headers: {
        'If-Match': formatIfMatch(revision),
      },
      body,
    },
  );
  return {
    data: result.data.data,
    revision: result.data.data.revision,
    etag: result.etag,
  };
}

/**
 * POST /api/v1/admin/services/:id/publish
 * Publishes a service. Sends If-Match with formatted revision.
 */
export async function publishService(
  id: string,
  revision: number,
): Promise<{ data: AdminServiceDetail; revision: number; etag: number | null }> {
  const result = await apiFetch(
    `/api/v1/admin/services/${encodeURIComponent(id)}/publish`,
    ServiceDetailResponseSchema,
    {
      method: 'POST',
      headers: {
        'If-Match': formatIfMatch(revision),
      },
    },
  );
  return {
    data: result.data.data,
    revision: result.data.data.revision,
    etag: result.etag,
  };
}

/**
 * POST /api/v1/admin/services/:id/unpublish
 * Unpublishes a service (reverts to draft). Sends If-Match with formatted revision.
 */
export async function unpublishService(
  id: string,
  revision: number,
): Promise<{ data: AdminServiceDetail; revision: number; etag: number | null }> {
  const result = await apiFetch(
    `/api/v1/admin/services/${encodeURIComponent(id)}/unpublish`,
    ServiceDetailResponseSchema,
    {
      method: 'POST',
      headers: {
        'If-Match': formatIfMatch(revision),
      },
    },
  );
  return {
    data: result.data.data,
    revision: result.data.data.revision,
    etag: result.etag,
  };
}

/**
 * DELETE /api/v1/admin/services/:id
 * Deletes a draft service. Sends If-Match with formatted revision.
 */
export async function deleteService(
  id: string,
  revision: number,
): Promise<{ success: true }> {
  const result = await apiFetch(
    `/api/v1/admin/services/${encodeURIComponent(id)}`,
    SuccessResponseSchema,
    {
      method: 'DELETE',
      headers: {
        'If-Match': formatIfMatch(revision),
      },
    },
  );
  return result.data;
}

/**
 * PATCH /api/v1/admin/services/reorder
 * Bulk updates services order and group assignments.
 */
export async function reorderServices(
  body: ReorderServicesRequest,
): Promise<{ success: true }> {
  ReorderServicesRequestSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/services/reorder', SuccessResponseSchema, {
    method: 'PATCH',
    body,
  });
  return result.data;
}
