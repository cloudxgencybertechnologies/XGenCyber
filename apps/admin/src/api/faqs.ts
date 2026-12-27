import {
  FaqSchema,
  CreateFaqSchema,
  UpdateFaqSchema,
  type Faq,
  type CreateFaq,
  type UpdateFaq,
  type FaqScope,
  z,
} from '@site/shared';
import { apiFetch, formatIfMatch, SuccessResponseSchema, type SuccessResponse } from './core.js';

export const ListFaqsResponseSchema = z.strictObject({
  data: z.array(FaqSchema),
});
export type ListFaqsResponse = z.infer<typeof ListFaqsResponseSchema>;

export const FaqDetailResponseSchema = z.strictObject({
  data: FaqSchema,
});
export type FaqDetailResponse = z.infer<typeof FaqDetailResponseSchema>;

/**
 * GET /api/v1/admin/faqs
 * Returns list of FAQs sorted by order, optionally filtered by scope.
 */
export async function listFaqs(
  scope?: FaqScope,
  signal?: AbortSignal,
): Promise<ListFaqsResponse> {
  const url = scope
    ? `/api/v1/admin/faqs?scope=${encodeURIComponent(scope)}`
    : '/api/v1/admin/faqs';

  const result = await apiFetch(url, ListFaqsResponseSchema, {
    method: 'GET',
    signal,
  });
  return result.data;
}

/**
 * POST /api/v1/admin/faqs
 * Creates an FAQ. Starts with revision 0.
 */
export async function createFaq(
  body: CreateFaq,
): Promise<{ data: Faq; revision: number; etag: number | null }> {
  CreateFaqSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/faqs', FaqDetailResponseSchema, {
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
 * PATCH /api/v1/admin/faqs/:id
 * Conditionally updates an FAQ with If-Match revision check.
 */
export async function updateFaq(
  id: string,
  revision: number,
  body: UpdateFaq,
): Promise<{ data: Faq; revision: number; etag: number | null }> {
  UpdateFaqSchema.parse(body);
  const result = await apiFetch(
    `/api/v1/admin/faqs/${encodeURIComponent(id)}`,
    FaqDetailResponseSchema,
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
 * DELETE /api/v1/admin/faqs/:id
 * Conditionally deletes an FAQ with If-Match revision check.
 */
export async function deleteFaq(
  id: string,
  revision: number,
): Promise<SuccessResponse> {
  const result = await apiFetch(
    `/api/v1/admin/faqs/${encodeURIComponent(id)}`,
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
