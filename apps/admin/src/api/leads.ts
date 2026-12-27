import {
  AdminLeadListItemSchema,
  AdminLeadDetailSchema,
  AdminLeadsQuerySchema,
  UpdateLeadStatusRequestSchema,
  AddLeadNoteRequestSchema,
  type AdminLeadDetail,
  type AdminLeadsQuery,
  type UpdateLeadStatusRequest,
  type AddLeadNoteRequest,
  z,
} from '@site/shared';
import {
  apiFetch,
  formatIfMatch,
  SuccessResponseSchema,
  type SuccessResponse,
} from './core.js';

export const ListLeadsResponseSchema = z.strictObject({
  data: z.array(AdminLeadListItemSchema),
  meta: z.strictObject({
    total: z.number().int(),
    page: z.number().int(),
    limit: z.number().int(),
  }),
});
export type ListLeadsResponse = z.infer<typeof ListLeadsResponseSchema>;

export const LeadDetailResponseSchema = z.strictObject({
  data: AdminLeadDetailSchema,
});
export type LeadDetailResponse = z.infer<typeof LeadDetailResponseSchema>;

/**
 * GET /api/v1/admin/leads
 * Returns paginated list of leads filtered by status, category, date, or substring query.
 */
export async function listLeads(
  query?: AdminLeadsQuery,
  signal?: AbortSignal,
): Promise<ListLeadsResponse> {
  let url = '/api/v1/admin/leads';

  if (query) {
    AdminLeadsQuerySchema.parse(query);
    const searchParams = new URLSearchParams();

    if (query.status) {
      searchParams.set('status', query.status);
    }
    if (query.interestCategory) {
      searchParams.set('interestCategory', query.interestCategory);
    }
    if (query.q) {
      searchParams.set('q', query.q);
    }
    if (query.from) {
      searchParams.set(
        'from',
        query.from instanceof Date ? query.from.toISOString() : String(query.from),
      );
    }
    if (query.to) {
      searchParams.set(
        'to',
        query.to instanceof Date ? query.to.toISOString() : String(query.to),
      );
    }
    if (query.page !== undefined) {
      searchParams.set('page', String(query.page));
    }
    if (query.limit !== undefined) {
      searchParams.set('limit', String(query.limit));
    }

    const queryString = searchParams.toString();
    if (queryString) {
      url = `${url}?${queryString}`;
    }
  }

  const result = await apiFetch(url, ListLeadsResponseSchema, {
    method: 'GET',
    signal,
  });
  return result.data;
}

/**
 * GET /api/v1/admin/leads/:id
 * Fetches a single lead detail and its concurrency ETag revision.
 */
export async function getLead(
  id: string,
  signal?: AbortSignal,
): Promise<{ data: AdminLeadDetail; revision: number; etag: number | null }> {
  const result = await apiFetch(
    `/api/v1/admin/leads/${encodeURIComponent(id)}`,
    LeadDetailResponseSchema,
    {
      method: 'GET',
      signal,
    },
  );
  return {
    data: result.data.data,
    revision: result.data.data.revision,
    etag: result.etag,
  };
}

/**
 * PATCH /api/v1/admin/leads/:id
 * Updates lead status with If-Match revision check.
 */
export async function updateLeadStatus(
  id: string,
  revision: number,
  body: UpdateLeadStatusRequest,
): Promise<{ data: AdminLeadDetail; revision: number; etag: number | null }> {
  UpdateLeadStatusRequestSchema.parse(body);
  const result = await apiFetch(
    `/api/v1/admin/leads/${encodeURIComponent(id)}`,
    LeadDetailResponseSchema,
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
 * POST /api/v1/admin/leads/:id/notes
 * Appends a note. Does NOT send If-Match header and does not bump revision.
 */
export async function addLeadNote(
  id: string,
  body: AddLeadNoteRequest,
): Promise<{ data: AdminLeadDetail; revision: number; etag: number | null }> {
  AddLeadNoteRequestSchema.parse(body);
  const result = await apiFetch(
    `/api/v1/admin/leads/${encodeURIComponent(id)}/notes`,
    LeadDetailResponseSchema,
    {
      method: 'POST',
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
 * DELETE /api/v1/admin/leads/:id
 * Conditionally deletes a lead with If-Match revision check.
 */
export async function deleteLead(
  id: string,
  revision: number,
): Promise<SuccessResponse> {
  const result = await apiFetch(
    `/api/v1/admin/leads/${encodeURIComponent(id)}`,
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

export { exportLeadsCsv, parseFilenameFromContentDisposition } from './leadsExport.js';

