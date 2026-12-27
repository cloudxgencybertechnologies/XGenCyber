import type { Types } from 'mongoose';
import { AuditLog, type IAuditChange } from '../models/AuditLog.js';
import { logger } from '../lib/logger.js';

export interface CreateAuditLogParams {
  actor?: Types.ObjectId | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  changes?: IAuditChange[];
  ipHash: string;
  userAgent?: string;
  at?: Date;
}

/**
 * Creates an immutable AuditLog entry (SEC-011).
 * Never throws to the caller; errors are logged to the server logger.
 */
export async function logAuditEvent(params: CreateAuditLogParams): Promise<void> {
  try {
    await AuditLog.create({
      actor: params.actor ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      changes: params.changes ?? [],
      ipHash: params.ipHash,
      userAgent: (params.userAgent && params.userAgent.trim().length > 0) ? params.userAgent.slice(0, 500) : 'unknown',
      at: params.at ?? new Date(),
    });
  } catch (err) {
    logger.error({ err, action: params.action }, 'Failed to record audit log entry');
  }
}

const SERVICE_SCALAR_FIELDS = ['title', 'slug', 'category', 'group', 'iconKey', 'order', 'status'] as const;
const SERVICE_LONG_FIELDS = [
  'summary',
  'overview',
  'audience',
  'deliverables',
  'processSteps',
  'standards',
  'faqs',
  'seo',
  'benefits',
  'methodology',
  'whyPartner',
] as const;

/**
 * Builds an audit changes array for a service mutation per D5:
 * - Records field names only for long text fields (no from/to values).
 * - Records { field, from, to } for scalar fields.
 */
export function buildServiceAuditChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): IAuditChange[] {
  const changes: IAuditChange[] = [];

  for (const field of SERVICE_SCALAR_FIELDS) {
    const valBefore = before[field];
    const valAfter = after[field];
    const strBefore = valBefore != null ? String(valBefore) : undefined;
    const strAfter = valAfter != null ? String(valAfter) : undefined;

    if (strBefore !== strAfter && valAfter !== undefined) {
      changes.push({
        field,
        from: valBefore,
        to: valAfter,
      });
    }
  }

  for (const field of SERVICE_LONG_FIELDS) {
    const valBefore = before[field];
    const valAfter = after[field];
    if (valAfter !== undefined && JSON.stringify(valBefore) !== JSON.stringify(valAfter)) {
      // Record field name only per D5
      changes.push({ field });
    }
  }

  return changes;
}

/**
 * Builds an audit changes array for a group mutation.
 */
export function buildGroupAuditChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): IAuditChange[] {
  const changes: IAuditChange[] = [];
  const fields = ['name', 'slug', 'category', 'order'] as const;

  for (const field of fields) {
    const valBefore = before[field];
    const valAfter = after[field];
    const strBefore = valBefore != null ? String(valBefore) : undefined;
    const strAfter = valAfter != null ? String(valAfter) : undefined;

    if (strBefore !== strAfter && valAfter !== undefined) {
      changes.push({
        field,
        from: valBefore,
        to: valAfter,
      });
    }
  }

  return changes;
}
