import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import {
  UserSchema,
  ServiceGroupSchema,
  ServiceSchema,
  LeadSchema,
  TeamMemberSchema,
  FaqSchema,
} from '../models/index.js';
import {
  SafeUserSchema,
  ServiceGroupSchema as SharedServiceGroupSchema,
  ServiceSchema as SharedServiceSchema,
  LeadSchema as SharedLeadSchema,
  TeamMemberSchema as SharedTeamMemberSchema,
  FaqSchema as SharedFaqSchema,
} from '@site/shared';

/**
 * Extracts all dotted property paths from a Zod schema object shape recursively.
 */
function getZodKeys(schema: z.ZodTypeAny, prefix = ''): string[] {
  let current = schema;

  // Unwrap effects, optional, nullable, defaults
  while (
    current instanceof z.ZodOptional ||
    current instanceof z.ZodNullable ||
    current instanceof z.ZodDefault
  ) {
    current = current.def.innerType;
  }

  if (current instanceof z.ZodObject) {
    const shape = current.shape;
    const keys: string[] = [];
    for (const [key, value] of Object.entries(shape)) {
      const fullPath = prefix ? `${prefix}.${key}` : key;
      keys.push(fullPath);
      keys.push(...getZodKeys(value as z.ZodTypeAny, fullPath));
    }
    return keys;
  }

  return [];
}

describe('Milestone M3 — Schema Contract & Secret Leakage Prevention (M3 Requirement 5, SEC-001, SEC-002, SEC-060)', () => {
  // Fields explicitly ignored across all contract comparisons
  const IGNORED_PATHS = new Set(['_id', 'id', '__v', 'createdAt', 'updatedAt']);

  // Documented allowlist of server-only fields that MUST NOT leak to @site/shared
  const SERVER_ONLY_USER_FIELDS = [
    'passwordHash',
    'mfa',
    'mfa.enabled',
    'mfa.secretEnc',
    'mfa.recoveryCodeHashes',
    'mfa.lastAcceptedTimeStep',
    'mfa.failedAttempts',
    'mfa.lockedUntil',
    'failedLoginCount',
    'lockedUntil',
    'failedPasswordReauthCount',
    'passwordChangedAt',
    'invite',
    'invite.tokenHash',
    'invite.expiresAt',
    'enrollment',
    'enrollment.tokenHash',
    'enrollment.expiresAt',
    'enrollment.attempts',
  ];

  it('guarantees server-only sensitive fields NEVER exist in @site/shared user schemas', () => {
    const sharedUserKeys = new Set(getZodKeys(SafeUserSchema));

    for (const serverField of SERVER_ONLY_USER_FIELDS) {
      expect(
        sharedUserKeys.has(serverField),
        `CRITICAL SECURITY LEAK: Server-only field '${serverField}' was found in @site/shared SafeUserSchema!`,
      ).toBe(false);

      // Also ensure no prefix matches (e.g. 'mfa' or 'invite')
      const prefix = serverField.split('.')[0]!;
      expect(
        sharedUserKeys.has(prefix),
        `CRITICAL SECURITY LEAK: Server-only prefix '${prefix}' was found in @site/shared SafeUserSchema!`,
      ).toBe(false);
    }
  });

  it('User model paths (excluding server-only allowlist and ignored) align with SafeUserSchema', () => {
    const mongoosePaths = Object.keys(UserSchema.paths).filter(
      (p) => !IGNORED_PATHS.has(p),
    );
    const sharedKeys = new Set(getZodKeys(SafeUserSchema));
    const serverOnlySet = new Set(SERVER_ONLY_USER_FIELDS);

    for (const path of mongoosePaths) {
      if (
        serverOnlySet.has(path) ||
        path.startsWith('mfa.') ||
        path.startsWith('invite.') ||
        path.startsWith('enrollment.')
      ) {
        continue; // Allowed server-only fields
      }
      expect(
        sharedKeys.has(path),
        `User path '${path}' defined in Mongoose is missing in @site/shared SafeUserSchema`,
      ).toBe(true);
    }
  });

  it('ServiceGroup model paths align with @site/shared ServiceGroupSchema', () => {
    const mongoosePaths = Object.keys(ServiceGroupSchema.paths).filter(
      (p) => !IGNORED_PATHS.has(p),
    );
    const sharedKeys = new Set(getZodKeys(SharedServiceGroupSchema));

    for (const path of mongoosePaths) {
      expect(
        sharedKeys.has(path),
        `ServiceGroup path '${path}' defined in Mongoose is missing in @site/shared`,
      ).toBe(true);
    }
  });

  it('Service model paths align with @site/shared ServiceSchema', () => {
    const mongoosePaths = Object.keys(ServiceSchema.paths).filter(
      (p) =>
        !IGNORED_PATHS.has(p) &&
        !p.includes('.$') && // ignore internal array positional schemas
        !p.endsWith('.$*'),
    );
    const sharedKeys = new Set(getZodKeys(SharedServiceSchema));

    for (const path of mongoosePaths) {
      // Map base paths
      const basePath = path.replace(/\.\d+/g, '');
      expect(
        sharedKeys.has(basePath) || sharedKeys.has(path),
        `Service path '${path}' defined in Mongoose is missing in @site/shared ServiceSchema`,
      ).toBe(true);
    }
  });

  it('Lead model paths align with @site/shared LeadSchema', () => {
    const mongoosePaths = Object.keys(LeadSchema.paths).filter(
      (p) => !IGNORED_PATHS.has(p) && !p.includes('.$'),
    );
    const sharedKeys = new Set(getZodKeys(SharedLeadSchema));

    for (const path of mongoosePaths) {
      const basePath = path.replace(/\.\d+/g, '');
      expect(
        sharedKeys.has(basePath) || sharedKeys.has(path),
        `Lead path '${path}' defined in Mongoose is missing in @site/shared LeadSchema`,
      ).toBe(true);
    }
  });

  it('TeamMember model paths align with @site/shared TeamMemberSchema', () => {
    const mongoosePaths = Object.keys(TeamMemberSchema.paths).filter(
      (p) => !IGNORED_PATHS.has(p) && !p.includes('.$'),
    );
    const sharedKeys = new Set(getZodKeys(SharedTeamMemberSchema));

    for (const path of mongoosePaths) {
      expect(
        sharedKeys.has(path),
        `TeamMember path '${path}' defined in Mongoose is missing in @site/shared TeamMemberSchema`,
      ).toBe(true);
    }
  });

  it('Faq model paths align with @site/shared FaqSchema', () => {
    const mongoosePaths = Object.keys(FaqSchema.paths).filter(
      (p) => !IGNORED_PATHS.has(p),
    );
    const sharedKeys = new Set(getZodKeys(SharedFaqSchema));

    for (const path of mongoosePaths) {
      expect(
        sharedKeys.has(path),
        `Faq path '${path}' defined in Mongoose is missing in @site/shared FaqSchema`,
      ).toBe(true);
    }
  });
});
