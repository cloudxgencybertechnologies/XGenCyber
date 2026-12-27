import { AdminAuditLogItemSchema, z } from '@site/shared';
import { apiFetch } from './core.js';

export const AuditLogsResponseSchema = z.strictObject({
  data: z.array(AdminAuditLogItemSchema),
  meta: z.strictObject({
    total: z.number().int().min(0),
    page: z.number().int().min(1),
    limit: z.number().int().min(1),
  }),
});
export type AuditLogsResponse = z.infer<typeof AuditLogsResponseSchema>;

export interface ListAuditLogsQuery {
  entityType?: string;
  actor?: string;
  from?: string | Date;
  to?: string | Date;
  page?: number;
  limit?: number;
}

/**
 * GET /api/v1/admin/audit-logs
 * Fetches paginated audit logs with optional filtering.
 */
export async function listAuditLogs(
  query?: ListAuditLogsQuery,
  signal?: AbortSignal,
): Promise<AuditLogsResponse> {
  const searchParams = new URLSearchParams();
  if (query) {
    if (query.entityType && query.entityType.trim()) {
      searchParams.set('entityType', query.entityType.trim());
    }
    if (query.actor && query.actor.trim()) {
      searchParams.set('actor', query.actor.trim());
    }
    if (query.from) {
      searchParams.set(
        'from',
        query.from instanceof Date ? query.from.toISOString() : query.from,
      );
    }
    if (query.to) {
      searchParams.set(
        'to',
        query.to instanceof Date ? query.to.toISOString() : query.to,
      );
    }
    if (query.page && query.page > 0) {
      searchParams.set('page', String(query.page));
    }
    if (query.limit && query.limit > 0) {
      searchParams.set('limit', String(query.limit));
    }
  }

  const qs = searchParams.toString();
  const endpoint = `/api/v1/admin/audit-logs${qs ? `?${qs}` : ''}`;
  const result = await apiFetch(endpoint, AuditLogsResponseSchema, {
    method: 'GET',
    signal,
  });
  return result.data;
}
