import { z } from 'zod';

export const AdminDashboardResponseSchema = z.strictObject({
  data: z.strictObject({
    newLeads: z.number().int().min(0),
    leadsLast30Days: z.number().int().min(0),
    servicesByStatus: z.strictObject({
      published: z.number().int().min(0),
      draft: z.number().int().min(0),
    }),
    recentAudit: z
      .array(
        z.strictObject({
          action: z.string(),
          entityType: z.string(),
          at: z.coerce.date(),
        }),
      )
      .max(5),
  }),
});
export type AdminDashboardResponse = z.infer<typeof AdminDashboardResponseSchema>;
