import { describe, it, expect } from 'vitest';
import {
  ListLeadsResponseSchema,
  LeadDetailResponseSchema,
} from '../api/leads.js';
import type { AdminLeadListItem, AdminLeadDetail } from '@site/shared';

describe('Admin Leads Schema Contracts (ITEM B, D1)', () => {
  // Real mapper body matching toAdminLeadListItem in apps/api/src/lib/mappers.ts:268-282
  const realListItemPayload: AdminLeadListItem = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    createdAt: new Date('2026-10-15T12:00:00.000Z'),
    name: 'Jane Doe',
    email: 'jane@example.com',
    company: 'Acme Security',
    interestCategory: 'security',
    serviceTitleSnapshot: 'Cloud Security Audit',
    status: 'new',
    revision: 0,
    noteCount: 1,
  };

  // Real mapper body matching toAdminLeadDetail in apps/api/src/lib/mappers.ts:288-318
  const realDetailPayload: AdminLeadDetail = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    name: 'Jane Doe',
    email: 'jane@example.com',
    company: 'Acme Security',
    phone: '+1 555-0199',
    interestCategory: 'security',
    service: '64f1a2b3c4d5e6f7a8b9c0ee',
    serviceTitleSnapshot: 'Cloud Security Audit',
    message: 'We require a comprehensive pentest and architecture review.',
    consent: {
      accepted: true,
      at: new Date('2026-10-15T12:00:00.000Z'),
      policyVersion: 'v1.0',
    },
    status: 'new',
    notes: [
      {
        authorId: '64f1a2b3c4d5e6f7a8b9c0aa',
        text: 'Initial outreach sent via email.',
        at: new Date('2026-10-15T12:30:00.000Z'),
      },
    ],
    source: {
      page: '/services/cloud-security-audit',
    },
    expiresAt: new Date('2027-04-15T12:00:00.000Z'),
    createdAt: new Date('2026-10-15T12:00:00.000Z'),
    updatedAt: new Date('2026-10-15T12:00:00.000Z'),
    revision: 0,
  };

  describe('Contract Schema Strictness', () => {
    it('ListLeadsResponseSchema parses real mapper body and fails on extra keys', () => {
      const valid = {
        data: [realListItemPayload],
        meta: {
          total: 1,
          page: 1,
          limit: 20,
        },
      };
      expect(ListLeadsResponseSchema.safeParse(valid).success).toBe(true);

      const extraTop = { ...valid, extraKey: 'forbidden' };
      expect(ListLeadsResponseSchema.safeParse(extraTop).success).toBe(false);

      const extraItem = {
        ...valid,
        data: [{ ...realListItemPayload, rogueProperty: 'fail' }],
      };
      expect(ListLeadsResponseSchema.safeParse(extraItem).success).toBe(false);

      const extraMeta = {
        ...valid,
        meta: { ...valid.meta, rogueMeta: 42 },
      };
      expect(ListLeadsResponseSchema.safeParse(extraMeta).success).toBe(false);
    });

    it('LeadDetailResponseSchema parses real mapper body and fails on extra keys', () => {
      const valid = { data: realDetailPayload };
      expect(LeadDetailResponseSchema.safeParse(valid).success).toBe(true);

      const extraTop = { ...valid, extraKey: 'forbidden' };
      expect(LeadDetailResponseSchema.safeParse(extraTop).success).toBe(false);

      const extraDetail = {
        data: { ...realDetailPayload, rogueField: 'fail' },
      };
      expect(LeadDetailResponseSchema.safeParse(extraDetail).success).toBe(false);

      const extraNote = {
        data: {
          ...realDetailPayload,
          notes: [{ ...realDetailPayload.notes[0], rogueNoteField: 'fail' }],
        },
      };
      expect(LeadDetailResponseSchema.safeParse(extraNote).success).toBe(false);
    });

    it('parses real mapper output fixture copied from m6bModelsMappers directly through client schemas', () => {
      const realMapperListOutput = {
        data: [
          {
            id: '507f1f77bcf86cd799439011',
            createdAt: new Date('2026-10-15T12:00:00.000Z'),
            name: 'Charlie Root',
            email: 'charlie@example.com',
            company: 'Sec Corp',
            interestCategory: 'both',
            serviceTitleSnapshot: 'Security Audit',
            status: 'new',
            revision: 4,
            noteCount: 1,
          },
        ],
        meta: {
          total: 1,
          page: 1,
          limit: 20,
        },
      };

      const parsedList = ListLeadsResponseSchema.safeParse(realMapperListOutput);
      expect(parsedList.success).toBe(true);

      const realMapperDetailOutput = {
        data: {
          id: '507f1f77bcf86cd799439011',
          name: 'Charlie Root',
          email: 'charlie@example.com',
          company: 'Sec Corp',
          phone: '+123456789',
          interestCategory: 'both',
          service: null,
          serviceTitleSnapshot: 'Security Audit',
          message: 'Need full assessment.',
          consent: { accepted: true, at: new Date('2026-10-15T12:00:00.000Z'), policyVersion: 'v1.0' },
          status: 'new',
          notes: [{ authorId: '507f1f77bcf86cd799439012', text: 'Spoke with lead', at: new Date('2026-10-15T12:00:00.000Z') }],
          source: { page: '/services/audit' },
          expiresAt: new Date('2027-04-15T12:00:00.000Z'),
          createdAt: new Date('2026-10-15T12:00:00.000Z'),
          updatedAt: new Date('2026-10-15T12:00:00.000Z'),
          revision: 4,
        },
      };

      const parsedDetail = LeadDetailResponseSchema.safeParse(realMapperDetailOutput);
      expect(parsedDetail.success).toBe(true);
    });
  });
});
