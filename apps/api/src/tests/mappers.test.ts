import { describe, it, expect } from 'vitest';
import {
  SafeUserSchema,
  PublicServiceCardSchema,
  PublicServiceDetailSchema,
  PublicTeamMemberSchema,
  PublicFaqSchema,
} from '@site/shared';
import {
  toSafeUser,
  toPublicServiceCard,
  toPublicServiceDetail,
  toPublicTeamMember,
  toPublicFaq,
  type RawUserDoc,
  type RawServiceDoc,
  type RawTeamMemberDoc,
  type RawFaqDoc,
} from '../lib/mappers.js';

describe('Milestone M2 — Explicit Field Mapping & DTO Validation (SEC-021, SEC-030)', () => {
  it('toSafeUser maps allowed fields explicitly and excludes passwordHash & mfa', () => {
    const rawUser: RawUserDoc = {
      _id: '507f1f77bcf86cd799439011',
      email: 'admin@domain.com',
      name: 'Site Administrator',
      role: 'admin',
      isActive: true,
      lastLoginAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$supersecrethash',
      mfa: { enabled: true, secretEnc: 'encrypted_mfa_secret' },
    };

    const mapped = toSafeUser(rawUser);

    // Assert absence of sensitive fields
    expect((mapped as Record<string, unknown>).passwordHash).toBeUndefined();
    expect((mapped as Record<string, unknown>).mfa).toBeUndefined();

    // Validate with shared SafeUserSchema
    const parseResult = SafeUserSchema.safeParse(mapped);
    expect(parseResult.success).toBe(true);
  });

  it('toPublicServiceCard maps public fields explicitly and omits draft status and createdBy', () => {
    const rawService: RawServiceDoc = {
      _id: '507f1f77bcf86cd799439011',
      title: 'Cloud Penetration Testing',
      slug: 'cloud-penetration-testing',
      category: 'security',
      group: { slug: 'cloud-security', name: 'Cloud Security' },
      summary: 'Thorough penetration testing for cloud infrastructure.',
      iconKey: 'shield-check',
      order: 1,
      status: 'draft',
      createdBy: '507f1f77bcf86cd799439013',
    };

    const mapped = toPublicServiceCard(rawService);

    // Verify internal fields are omitted
    expect((mapped as Record<string, unknown>).status).toBeUndefined();
    expect((mapped as Record<string, unknown>).createdBy).toBeUndefined();

    // Validate with PublicServiceCardSchema
    const parseResult = PublicServiceCardSchema.safeParse(mapped);
    expect(parseResult.success).toBe(true);
  });

  it('toPublicServiceDetail maps detailed public service and parses cleanly with PublicServiceDetailSchema', () => {
    const rawService: RawServiceDoc = {
      _id: '507f1f77bcf86cd799439011',
      title: 'AI Threat Modeling',
      slug: 'ai-threat-modeling',
      category: 'ai',
      group: { slug: 'cloud-security', name: 'Cloud Security' },
      summary: 'Specialized threat modeling for LLMs and agentic pipelines.',
      overview: ['Overview paragraph 1.'],
      audience: [{ title: 'AI Founders', text: 'Leaders building agents.' }],
      deliverables: ['Threat Matrix Report'],
      processSteps: [{ title: 'Ingestion', text: 'Analyze pipelines.' }],
      standards: ['OWASP Top 10 for LLMs'],
      faqs: [{ question: 'Is this automated?', answer: 'We use human-led inspection.' }],
      iconKey: 'bot',
      relatedServices: [],
      seo: { title: 'AI Threat Modeling', description: 'Protect your AI infrastructure.' },
      order: 1,
      publishedAt: new Date(),
    };

    const mapped = toPublicServiceDetail(rawService);
    const parseResult = PublicServiceDetailSchema.safeParse(mapped);
    expect(parseResult.success).toBe(true);
  });

  it('toPublicTeamMember maps team member and parses with PublicTeamMemberSchema', () => {
    const rawTeam: RawTeamMemberDoc = {
      _id: '507f1f77bcf86cd799439011',
      name: 'Bob Vance',
      roleTitle: 'Chief Information Security Officer',
      bio: 'Leading cybersecurity operations and risk architecture.',
      credentials: ['CISSP', 'CISM'],
      initials: 'BV',
      order: 1,
      status: 'draft',
    };

    const mapped = toPublicTeamMember(rawTeam);
    expect((mapped as Record<string, unknown>).status).toBeUndefined();

    const parseResult = PublicTeamMemberSchema.safeParse(mapped);
    expect(parseResult.success).toBe(true);
  });

  it('toPublicFaq maps FAQ and parses with PublicFaqSchema', () => {
    const rawFaq: RawFaqDoc = {
      _id: '507f1f77bcf86cd799439011',
      question: 'What is your typical audit turnaround time?',
      answer: 'Initial reports are delivered within 10 business days.',
      scope: 'contact',
      order: 1,
      status: 'draft',
    };

    const mapped = toPublicFaq(rawFaq);
    expect((mapped as Record<string, unknown>).status).toBeUndefined();

    const parseResult = PublicFaqSchema.safeParse(mapped);
    expect(parseResult.success).toBe(true);
  });
});
