import { z } from '@site/shared';
import { apiFetch } from './core.js';

export const DashboardResponseSchema = z.strictObject({
  data: z.strictObject({
    newLeads: z.number().int().min(0),
    leadsLast30Days: z.number().int().min(0),
    servicesByStatus: z.strictObject({
      published: z.number().int().min(0),
      draft: z.number().int().min(0),
    }),
    recentAudit: z.array(
      z.strictObject({
        action: z.string(),
        entityType: z.string(),
        at: z.coerce.date(),
      }),
    ),
  }),
});
export type DashboardResponse = z.infer<typeof DashboardResponseSchema>;

/**
 * GET /api/v1/admin/dashboard
 * Fetches dashboard counts and recent audit events.
 */
export async function getDashboard(signal?: AbortSignal): Promise<DashboardResponse> {
  const result = await apiFetch('/api/v1/admin/dashboard', DashboardResponseSchema, {
    method: 'GET',
    signal,
  });
  return result.data;
}
