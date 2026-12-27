import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { Setting, TeamMember, Faq, Lead, AuditLog } from '../models/index.js';
import {
  deriveTeamInitials,
  toAdminLeadListItem,
  toAdminLeadDetail,
  toAdminAuditLogItem,
  toAdminTeamMember,
  toAdminFaq,
} from '../lib/mappers.js';

describe('ITEM B: M6b Models, Indexes, and Mappers', () => {
  let dbHandle: TestDatabaseHandle;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await Setting.createIndexes();
    await TeamMember.createIndexes();
    await Faq.createIndexes();
    await Lead.createIndexes();
    await AuditLog.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  it('Decision D3: deriveTeamInitials computes uppercase Unicode code points', () => {
    expect(deriveTeamInitials('Ada Lovelace')).toBe('AL');
    expect(deriveTeamInitials('Madonna')).toBe('M');
    expect(deriveTeamInitials('élan vital')).toBe('ÉV');
    expect(deriveTeamInitials('  a   b  c ')).toBe('AB');
    expect(deriveTeamInitials('🚀 Rocket Man')).toBe('🚀R');
  });

  it('Setting, TeamMember, Faq, Lead have integer revision defaulting to 0', async () => {
    const s = await Setting.create({
      key: 'home.trustItems',
      value: ['A', 'B', 'C', 'D'],
    });
    expect(s.revision).toBe(0);

    const t = await TeamMember.create({
      name: 'Ada Lovelace',
      roleTitle: 'Analyst',
      bio: 'Bio text goes here.',
      credentials: ['CISSP'],
      initials: 'AL',
      order: 1,
      status: 'draft',
    });
    expect(t.revision).toBe(0);

    const f = await Faq.create({
      question: 'Is red teaming continuous?',
      answer: 'Yes, it can be scheduled periodically.',
      scope: 'company',
      order: 1,
      status: 'draft',
    });
    expect(f.revision).toBe(0);

    const l = await Lead.create({
      name: 'Bob Smith',
      email: 'bob@example.com',
      interestCategory: 'ai',
      message: 'Interested in AI testing.',
      consent: {
        accepted: true,
        at: new Date(),
        policyVersion: 'v1.0',
      },
      status: 'new',
      notes: [],
      source: {
        page: '/contact',
        ipHash: 'ip-hash',
        userAgent: 'TestBrowser',
      },
      expiresAt: new Date(Date.now() + 86400000),
    });
    expect(l.revision).toBe(0);
  });

  it('Lead indexes include createdAt: -1', () => {
    const indexes = Lead.schema.indexes();
    const hasCreatedAt = indexes.some(([idx]) => idx && (idx as Record<string, number>).createdAt === -1 && Object.keys(idx).length === 1);
    expect(hasCreatedAt).toBe(true);
  });

  it('AuditLog indexes include entityType: 1, at: -1 and actor: 1, at: -1', () => {
    const indexes = AuditLog.schema.indexes();
    const hasEntityTypeAt = indexes.some(([idx]) => {
      const keys = Object.keys(idx);
      return keys.length === 2 && (idx as Record<string, number>).entityType === 1 && (idx as Record<string, number>).at === -1;
    });
    const hasActorAt = indexes.some(([idx]) => {
      const keys = Object.keys(idx);
      return keys.length === 2 && (idx as Record<string, number>).actor === 1 && (idx as Record<string, number>).at === -1;
    });
    expect(hasEntityTypeAt).toBe(true);
    expect(hasActorAt).toBe(true);
  });

  it('Decision D1: conditional update increments revision and updates updatedAt timestamp', async () => {
    const member = await TeamMember.create({
      name: 'Alan Turing',
      roleTitle: 'Cryptanalyst',
      bio: 'Pioneer in computing.',
      credentials: ['PhD'],
      initials: 'AT',
      order: 1,
      status: 'draft',
    });
    const originalUpdatedAt = member.updatedAt;

    // Small delay so updatedAt difference is observable
    await new Promise((r) => setTimeout(r, 10));

    const updated = await TeamMember.findOneAndUpdate(
      { _id: member._id, revision: member.revision },
      { $set: { roleTitle: 'Lead Cryptanalyst' }, $inc: { revision: 1 } },
      { returnDocument: 'after' },
    );

    expect(updated).not.toBeNull();
    expect(updated!.revision).toBe(1);
    expect(updated!.roleTitle).toBe('Lead Cryptanalyst');
    expect(updated!.updatedAt.getTime()).toBeGreaterThan(originalUpdatedAt.getTime());
  });

  it('Mappers produce clean DTOs omitting ipHash and userAgent', () => {
    const mockLead = {
      _id: '507f1f77bcf86cd799439011',
      name: 'Charlie Root',
      email: 'charlie@example.com',
      company: 'Sec Corp',
      phone: '+123456789',
      interestCategory: 'both',
      serviceTitleSnapshot: 'Security Audit',
      message: 'Need full assessment.',
      consent: { accepted: true, at: new Date(), policyVersion: 'v1.0' },
      status: 'new',
      notes: [{ authorId: '507f1f77bcf86cd799439012', text: 'Spoke with lead', at: new Date() }],
      source: { page: '/services/audit', ipHash: 'SECRET_HASH', userAgent: 'SECRET_UA' },
      expiresAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      revision: 4,
    };

    const listItem = toAdminLeadListItem(mockLead);
    expect(listItem).toEqual({
      id: '507f1f77bcf86cd799439011',
      createdAt: mockLead.createdAt,
      name: 'Charlie Root',
      email: 'charlie@example.com',
      company: 'Sec Corp',
      interestCategory: 'both',
      serviceTitleSnapshot: 'Security Audit',
      status: 'new',
      revision: 4,
      noteCount: 1,
    });
    const listItemRecord = listItem as unknown as Record<string, unknown>;
    expect(listItemRecord['ipHash']).toBeUndefined();
    expect(listItemRecord['userAgent']).toBeUndefined();

    const detailItem = toAdminLeadDetail(mockLead);
    expect(detailItem.phone).toBe('+123456789');
    expect(detailItem.message).toBe('Need full assessment.');
    expect(detailItem.source).toEqual({ page: '/services/audit' });
    const detailSourceRecord = detailItem.source as unknown as Record<string, unknown>;
    expect(detailSourceRecord['ipHash']).toBeUndefined();
    expect(detailSourceRecord['userAgent']).toBeUndefined();

    const mockAudit = {
      _id: '507f1f77bcf86cd799439099',
      action: 'service.create',
      entityType: 'Service',
      entityId: '507f1f77bcf86cd799439011',
      actor: '507f1f77bcf86cd799439012',
      changes: [{ field: 'title', to: 'New Title' }],
      ipHash: 'LEAK_IP',
      userAgent: 'LEAK_UA',
      at: new Date(),
    };
    const adminAudit = toAdminAuditLogItem(mockAudit);
    expect(adminAudit.id).toBe('507f1f77bcf86cd799439099');
    const adminAuditRecord = adminAudit as unknown as Record<string, unknown>;
    expect(adminAuditRecord['ipHash']).toBeUndefined();
    expect(adminAuditRecord['userAgent']).toBeUndefined();

    // Verify toAdminTeamMember and toAdminFaq
    const teamDto = toAdminTeamMember({
      _id: '507f1f77bcf86cd799439022',
      name: 'Ada Lovelace',
      roleTitle: 'Chief Scientist',
      bio: 'Pioneer',
      credentials: ['PhD'],
      initials: 'AL',
      order: 1,
      status: 'published',
      revision: 2,
    });
    expect(teamDto.initials).toBe('AL');
    expect(teamDto.revision).toBe(2);

    const faqDto = toAdminFaq({
      _id: '507f1f77bcf86cd799439033',
      question: 'Why us?',
      answer: 'Because.',
      scope: 'general',
      order: 1,
      status: 'published',
      revision: 3,
    });
    expect(faqDto.question).toBe('Why us?');
    expect(faqDto.revision).toBe(3);
  });
});
