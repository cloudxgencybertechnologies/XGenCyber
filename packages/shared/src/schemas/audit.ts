import { z } from 'zod';
import { ObjectIdSchema } from '../primitives.js';

export const AuditChangeSchema = z.strictObject({
  field: z.string(),
  from: z.any().optional(),
  to: z.any().optional(),
});
export type AuditChange = z.infer<typeof AuditChangeSchema>;

export const AuditLogSchema = z.strictObject({
  id: ObjectIdSchema,
  actor: ObjectIdSchema.nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable().optional(),
  changes: z.array(AuditChangeSchema).default([]),
  ipHash: z.string(),
  userAgent: z.string().max(200),
  at: z.coerce.date(),
});
export type AuditLog = z.infer<typeof AuditLogSchema>;

export const QueryAuditLogsSchema = z
  .strictObject({
    entityType: z.string().optional(),
    actor: ObjectIdSchema.optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine(
    (data) => {
      if (data.from && data.to && data.from > data.to) {
        return false;
      }
      return true;
    },
    { message: 'from date cannot be after to date', path: ['from'] },
  );
export type QueryAuditLogs = z.infer<typeof QueryAuditLogsSchema>;

export const AdminAuditLogItemSchema = z.strictObject({
  id: ObjectIdSchema,
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable().optional(),
  actor: ObjectIdSchema.nullable(),
  changes: z.array(AuditChangeSchema).default([]),
  at: z.coerce.date(),
});
export type AdminAuditLogItem = z.infer<typeof AdminAuditLogItemSchema>;

