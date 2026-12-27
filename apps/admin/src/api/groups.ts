import {
  ServiceGroupSchema,
  CreateServiceGroupSchema,
  UpdateServiceGroupSchema,
  type ServiceGroup,
  type CreateServiceGroup,
  type UpdateServiceGroup,
  z,
} from '@site/shared';
import { apiFetch, formatIfMatch, SuccessResponseSchema } from './core.js';

export const ListGroupsResponseSchema = z.strictObject({
  data: z.array(ServiceGroupSchema),
  meta: z.strictObject({
    total: z.number().int().min(0),
  }),
});
export type ListGroupsResponse = z.infer<typeof ListGroupsResponseSchema>;

/**
 * GET /api/v1/admin/groups
 * Lists all service groups sorted by category, then order.
 */
export async function listGroups(signal?: AbortSignal): Promise<ListGroupsResponse> {
  const result = await apiFetch('/api/v1/admin/groups', ListGroupsResponseSchema, {
    method: 'GET',
    signal,
  });
  return result.data;
}

export const GroupResponseSchema = z.strictObject({
  data: ServiceGroupSchema,
});
export type GroupResponse = z.infer<typeof GroupResponseSchema>;

/**
 * POST /api/v1/admin/groups
 * Creates a new service group. Revision starts at 0.
 */
export async function createGroup(
  body: CreateServiceGroup,
): Promise<{ data: ServiceGroup; revision: number; etag: number | null }> {
  CreateServiceGroupSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/groups', GroupResponseSchema, {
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
 * PATCH /api/v1/admin/groups/:id
 * Updates a service group. Sends If-Match with formatted revision.
 */
export async function updateGroup(
  id: string,
  revision: number,
  body: UpdateServiceGroup,
): Promise<{ data: ServiceGroup; revision: number; etag: number | null }> {
  UpdateServiceGroupSchema.parse(body);
  const result = await apiFetch(
    `/api/v1/admin/groups/${encodeURIComponent(id)}`,
    GroupResponseSchema,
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
 * DELETE /api/v1/admin/groups/:id
 * Deletes a service group. Sends If-Match with formatted revision.
 */
export async function deleteGroup(
  id: string,
  revision: number,
): Promise<{ success: true }> {
  const result = await apiFetch(
    `/api/v1/admin/groups/${encodeURIComponent(id)}`,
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
