import { describe, it, expect } from 'vitest';
import {
  AdminLeadsQuerySchema,
  AdminLeadListItemSchema,
  AdminLeadDetailSchema,
  AdminAuditLogItemSchema,
  AdminDashboardResponseSchema,
  AdminSettingSchema,
  TeamMemberSchema,
  FaqSchema,
  LeadSchema,
} from './index.js';

describe('ITEM B: M6b Shared Schemas and Revisions', () => {
  it('AdminLeadsQuerySchema validates query params and rejects from > to', () => {
    const valid = AdminLeadsQuerySchema.safeParse({
      status: 'new',
      interestCategory: 'security',
      q: 'Acme Corp',
      from: '2026-01-01T00:00:00Z',
      to: '2026-01-31T23:59:59Z',
      page: 2,
      limit: 10,
    });
    expect(valid.success).toBe(true);

    // from > to must fail
    const invalidDates = AdminLeadsQuerySchema.safeParse({
      from: '2026-02-01T00:00:00Z',
      to: '2026-01-01T00:00:00Z',
    });
    expect(invalidDates.success).toBe(false);

    // q > 100 must fail
    const invalidQ = AdminLeadsQuerySchema.safeParse({
      q: 'a'.repeat(101),
    });
    expect(invalidQ.success).toBe(false);
  });

  it('LeadSchema includes integer revision', () => {
    const valid = LeadSchema.safeParse({
      id: '507f1f77bcf86cd799439011',
      name: 'Jane Doe',
      email: 'jane@example.com',
      interestCategory: 'security',
      message: 'Need penetration testing.',
      consent: {
        accepted: true,
        at: new Date(),
        policyVersion: 'v1.0',
      },
      status: 'new',
      notes: [],
      source: {
        page: '/contact',
        ipHash: 'hash',
        userAgent: 'Agent',
      },
      expiresAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      revision: 0,
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.revision).toBe(0);
    }
  });

  it('AdminLeadListItemSchema and AdminLeadDetailSchema validate and reject ipHash/userAgent', () => {
    const validItem = AdminLeadListItemSchema.safeParse({
      id: '507f1f77bcf86cd799439011',
      createdAt: new Date(),
      name: 'Alice',
      email: 'alice@example.com',
      company: null,
      interestCategory: 'security',
      serviceTitleSnapshot: null,
      status: 'new',
      revision: 0,
      noteCount: 0,
    });
    expect(validItem.success).toBe(true);

    const leakyItem = AdminLeadListItemSchema.safeParse({
      id: '507f1f77bcf86cd799439011',
      createdAt: new Date(),
      name: 'Alice',
      email: 'alice@example.com',
      company: null,
      interestCategory: 'security',
      serviceTitleSnapshot: null,
      status: 'new',
      revision: 0,
      noteCount: 0,
      ipHash: 'leak',
    });
    expect(leakyItem.success).toBe(false);

    const validDetail = AdminLeadDetailSchema.safeParse({
      id: '507f1f77bcf86cd799439011',
      createdAt: new Date(),
      updatedAt: new Date(),
      expiresAt: new Date(),
      name: 'Alice',
      email: 'alice@example.com',
      company: null,
      phone: null,
      interestCategory: 'security',
      service: null,
      serviceTitleSnapshot: null,
      message: 'Hello',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      status: 'new',
      notes: [],
      source: { page: '/contact' },
      revision: 0,
    });
    expect(validDetail.success).toBe(true);

    const leakyDetail = AdminLeadDetailSchema.safeParse({
      id: '507f1f77bcf86cd799439011',
      createdAt: new Date(),
      updatedAt: new Date(),
      expiresAt: new Date(),
      name: 'Alice',
      email: 'alice@example.com',
      company: null,
      phone: null,
      interestCategory: 'security',
      service: null,
      serviceTitleSnapshot: null,
      message: 'Hello',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      status: 'new',
      notes: [],
      source: { page: '/contact' },
      revision: 0,
      ipHash: 'leak',
    });
    expect(leakyDetail.success).toBe(false);
  });

  it('TeamMemberSchema and FaqSchema include integer revision', () => {
    const team = TeamMemberSchema.safeParse({
      id: '507f1f77bcf86cd799439011',
      name: 'Ada Lovelace',
      roleTitle: 'Security Engineer',
      bio: 'Pioneer of computing and security research.',
      credentials: ['CISSP'],
      initials: 'AL',
      order: 1,
      status: 'draft',
      revision: 2,
    });
    expect(team.success).toBe(true);
    if (team.success) {
      expect(team.data.revision).toBe(2);
    }

    const faq = FaqSchema.safeParse({
      id: '507f1f77bcf86cd799439011',
      question: 'What is red teaming?',
      answer: 'A comprehensive adversarial simulation.',
      scope: 'home',
      order: 1,
      status: 'published',
      revision: 1,
    });
    expect(faq.success).toBe(true);
    if (faq.success) {
      expect(faq.data.revision).toBe(1);
    }
  });

  it('AdminSettingSchema validates key, value, revision, and timestamps', () => {
    const setting = AdminSettingSchema.safeParse({
      key: 'site.contact',
      value: { email: 'hello@example.com' },
      revision: 3,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    expect(setting.success).toBe(true);
  });

  it('AdminAuditLogItemSchema rejects ipHash and userAgent', () => {
    const valid = AdminAuditLogItemSchema.safeParse({
      id: '507f1f77bcf86cd799439011',
      action: 'service.update',
      entityType: 'Service',
      entityId: '507f1f77bcf86cd799439012',
      actor: '507f1f77bcf86cd799439013',
      changes: [{ field: 'title', from: 'Old', to: 'New' }],
      at: new Date(),
    });
    expect(valid.success).toBe(true);

    const leaky = AdminAuditLogItemSchema.safeParse({
      id: '507f1f77bcf86cd799439011',
      action: 'service.update',
      entityType: 'Service',
      ipHash: 'leaked-ip-hash',
      userAgent: 'Mozilla/5.0',
      at: new Date(),
    });
    expect(leaky.success).toBe(false);
  });

  it('AdminDashboardResponseSchema validates four exact keys', () => {
    const valid = AdminDashboardResponseSchema.safeParse({
      data: {
        newLeads: 5,
        leadsLast30Days: 12,
        servicesByStatus: { published: 10, draft: 3 },
        recentAudit: [
          { action: 'lead.status_updated', entityType: 'Lead', at: new Date() },
        ],
      },
    });
    expect(valid.success).toBe(true);
  });
});
