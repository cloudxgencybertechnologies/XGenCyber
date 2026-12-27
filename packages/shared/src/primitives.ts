/* eslint-disable no-control-regex */
import { z } from 'zod';

export const htmlTagRegex = /<\/?[a-zA-Z][^>]*>|<\s*\/?\s*script/i;
export const bidiOverrideRegex = /[\u202A-\u202E\u2066-\u2069]/;
export const singleLineControlRegex = /[\x00-\x1F\x7F]/;
export const multiLineControlRegex = /[\x00-\x09\x0B\x0C\x0E-\x1F\x7F]/;
export const objectIdRegex = /^[0-9a-fA-F]{24}$/;
export const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const mfaCodeRegex = /^(?:\d{6}|[0-9a-zA-Z]{4}(?:-[0-9a-zA-Z]{4}){3}|[0-9a-zA-Z]{16})$/;
export const inviteTokenRegex = /^[a-zA-Z0-9_-]{32,64}$/;

/**
 * Normalizes a Crockford Base32 recovery code:
 * - Converts to uppercase
 * - Strips optional hyphens
 * - Maps ambiguous characters: I/i/L/l -> 1, O/o -> 0
 */
export function normalizeRecoveryCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[-\s]/g, '')
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0');
}

export function createPlainTextSchema(options?: {
  min?: number;
  max?: number;
  multiline?: boolean;
  allowTags?: boolean;
}) {
  const min = options?.min ?? 1;
  const max = options?.max;
  const multiline = options?.multiline ?? false;
  const allowTags = options?.allowTags ?? false;

  let schema = z.string().normalize('NFC').trim();
  if (min > 0) {
    schema = schema.min(min);
  }
  if (typeof max === 'number' && max > 0) {
    schema = schema.max(max);
  }

  if (!allowTags) {
    schema = schema.refine((val) => !htmlTagRegex.test(val), {
      message: 'HTML tags are not allowed',
    });
  }

  return schema
    .refine((val) => !bidiOverrideRegex.test(val), {
      message: 'Unicode bidirectional override characters are not allowed',
    })
    .refine(
      (val) => (multiline ? !multiLineControlRegex.test(val) : !singleLineControlRegex.test(val)),
      {
        message: 'Control characters are not allowed',
      },
    );
}

export const EmailSchema = z
  .string()
  .normalize('NFC')
  .trim()
  .toLowerCase()
  .email()
  .max(254);

export const LoginPasswordSchema = z
  .string()
  .min(1)
  .max(128);

export const NewPasswordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .max(128, 'Password cannot exceed 128 characters');

export const MfaCodeSchema = z
  .string()
  .trim()
  .regex(mfaCodeRegex, 'Must be a 6-digit TOTP code or a valid recovery code');

export const InviteTokenSchema = z
  .string()
  .trim()
  .regex(inviteTokenRegex, 'Invalid invite token format');

export const ObjectIdSchema = z
  .string()
  .trim()
  .regex(objectIdRegex, 'Invalid ObjectId format');

export const SlugSchema = z
  .string()
  .normalize('NFC')
  .trim()
  .toLowerCase()
  .regex(slugRegex, 'Must be a valid kebab-case slug');

export const PaginationQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export const IdParamSchema = z.strictObject({
  id: ObjectIdSchema,
});
export type IdParam = z.infer<typeof IdParamSchema>;

/**
 * Pure function to parse an HTTP If-Match header string containing a quoted or unquoted integer revision (D1).
 * Returns non-negative integer or null if invalid/missing.
 */
export function parseIfMatch(header?: string | null): number | null {
  if (!header || typeof header !== 'string') return null;
  const trimmed = header.trim();
  const unquoted =
    trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2
      ? trimmed.slice(1, -1).trim()
      : trimmed;
  if (!/^\d+$/.test(unquoted)) return null;
  const parsed = parseInt(unquoted, 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}
