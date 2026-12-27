import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import type { Types } from 'mongoose';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { ServiceGroup } from '../models/ServiceGroup.js';
import { Service } from '../models/Service.js';
import { mockTestEnv } from './testEnv.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { DUMMY_ARGON2_HASH } from '../lib/password.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';

describe('Service Structured Sections API (/services/[slug] + admin)', () => {
  let dbHandle: TestDatabaseHandle;
  let app: ReturnType<typeof createApp>;
  let revalidateMock: ReturnType<typeof vi.fn>;
  let adminUser: InstanceType<typeof User>;
  let sessionToken: string;
  let csrfToken: string;
  let secGroup: InstanceType<typeof ServiceGroup>;
  const cookieName = getSessionCookieName(mockTestEnv);

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await ServiceGroup.createIndexes();
    await Service.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    await Service.deleteMany({});
    await ServiceGroup.deleteMany({});
    await Session.deleteMany({});
    await User.deleteMany({});

    revalidateMock = vi.fn().mockResolvedValue(undefined);
    app = createApp({
      env: mockTestEnv,
      revalidationClient: { revalidate: revalidateMock },
    });

    adminUser = await User.create({
      email: 'admin@example.com',
      name: 'Admin Tester',
      role: 'admin',
      passwordHash: DUMMY_ARGON2_HASH,
      isActive: true,
      mfa: { enabled: true, secretEnc: 'enc-secret' },
    });

    const sessionRes = await createSession({
      userId: adminUser._id as Types.ObjectId,
      stage: 'authenticated',
      ipHash: 'test-ip-hash',
      userAgent: 'vitest-agent',
    });
    sessionToken = sessionRes.sessionToken;
    csrfToken = computeCsrfToken(
      sessionRes.session.sessionIdHash,
      String(adminUser._id),
      mockTestEnv.SESSION_SECRET,
    );

    secGroup = await ServiceGroup.create({
      name: 'Offensive Security',
      slug: 'offensive-security',
      category: 'security',
      order: 1,
    });
  });

  it('admin creates and reads service with structured sections', async () => {
    const payload = {
      title: 'Cloud Penetration Testing',
      slug: 'cloud-penetration-testing',
      category: 'security',
      group: String(secGroup._id),
      summary: 'Thorough penetration testing for cloud infrastructure environments.',
      overview: ['First overview paragraph for cloud pentesting.'],
      iconKey: 'cloud',
      benefits: {
        intro: 'Key business and security benefits.',
        items: [
          {
            title: 'Actionable Intelligence',
            description: 'Receive real-time, high-fidelity findings with CVSS scores.',
          },
        ],
      },
      methodology: [
        {
          name: 'Reconnaissance',
          description: 'Enumerate exposed API endpoints and cloud IAM roles.',
        },
      ],
      whyPartner: {
        intro: 'Why choose our defensive and offensive operators.',
        reasons: [
          {
            title: 'Certified Operators',
            supportingLine: 'Our engineers hold active OSCP and CREST credentials.',
          },
        ],
      },
      deliverables: [
        {
          title: 'Executive Findings Report',
          description: 'High-level risk narrative for leadership.',
        },
      ],
    };

    const res = await request(app)
      .post('/api/v1/admin/services')
      .set('Cookie', [`${cookieName}=${sessionToken}`])
      .set('X-CSRF-Token', csrfToken)
      .set('Origin', mockTestEnv.ADMIN_ORIGIN)
      .send(payload);

    expect(res.status).toBe(201);
    expect(res.body.data.benefits?.items).toHaveLength(1);
    expect(res.body.data.benefits.items[0].title).toBe('Actionable Intelligence');
    expect(res.body.data.methodology).toHaveLength(1);
    expect(res.body.data.methodology[0].name).toBe('Reconnaissance');
    expect(res.body.data.whyPartner?.reasons).toHaveLength(1);
    expect(res.body.data.whyPartner.reasons[0].title).toBe('Certified Operators');
    expect(res.body.data.deliverables).toHaveLength(1);
    expect(res.body.data.deliverables[0].title).toBe('Executive Findings Report');
  });

  it('admin publish validation rejects bracket placeholders in structured sections', async () => {
    const service = await Service.create({
      title: 'Vulnerability Assessment',
      slug: 'vulnerability-assessment',
      category: 'security',
      group: secGroup._id,
      summary: 'Continuous scanning and validation of exposed organizational services.',
      overview: ['Overview paragraph without bracket placeholders.'],
      iconKey: 'shield-check',
      status: 'draft',
      revision: 0,
      benefits: {
        items: [
          {
            title: '[PLACEHOLDER BENEFIT]',
            description: 'Valid description that has enough characters.',
          },
        ],
      },
    });

    const pubRes = await request(app)
      .post(`/api/v1/admin/services/${service._id}/publish`)
      .set('Cookie', [`${cookieName}=${sessionToken}`])
      .set('X-CSRF-Token', csrfToken)
      .set('Origin', mockTestEnv.ADMIN_ORIGIN)
      .set('If-Match', '"0"');

    expect(pubRes.status).toBe(400);
    expect(pubRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
  });

  it('public GET /services/:slug returns structured sections for published service', async () => {
    await Service.create({
      title: 'Threat Intelligence Platform',
      slug: 'threat-intelligence-platform',
      category: 'security',
      group: secGroup._id,
      summary: 'Actionable real-time intelligence on external adversary threats.',
      overview: ['Overview text for threat intelligence platform.'],
      iconKey: 'globe',
      status: 'published',
      publishedAt: new Date(),
      revision: 1,
      benefits: {
        intro: 'Critical intelligence benefits for SOC teams.',
        items: [
          {
            title: 'Early Warning',
            description: 'Detect adversary infrastructure before campaigns launch.',
          },
        ],
      },
      methodology: [
        {
          name: 'Collection',
          description: 'Automated scraping and analyst curation across sources.',
        },
      ],
      whyPartner: {
        intro: 'Specialized intelligence tradecraft.',
        reasons: [
          {
            title: 'Analyst-in-the-Loop',
            supportingLine: 'Every indicator is manually scored for high confidence.',
          },
        ],
      },
      deliverables: [
        {
          title: 'Daily IOC Feeds',
          description: 'Machine-readable feeds for SIEM/SOAR ingestion.',
        },
      ],
    });

    const res = await request(app).get('/api/v1/public/services/threat-intelligence-platform');
    expect(res.status).toBe(200);
    expect(res.body.data.benefits?.items[0].title).toBe('Early Warning');
    expect(res.body.data.methodology[0].name).toBe('Collection');
    expect(res.body.data.whyPartner?.reasons[0].title).toBe('Analyst-in-the-Loop');
    expect(res.body.data.deliverables[0].title).toBe('Daily IOC Feeds');
  });

  it('public GET /services/:slug gracefully handles legacy service without structured sections', async () => {
    await Service.create({
      title: 'Legacy Pentest',
      slug: 'legacy-pentest',
      category: 'security',
      group: secGroup._id,
      summary: 'Legacy penetration testing service without new structured sections.',
      overview: ['Overview text for legacy pentest.'],
      deliverables: ['Legacy String Deliverable'],
      iconKey: 'shield-check',
      status: 'published',
      publishedAt: new Date(),
      revision: 1,
    });

    const res = await request(app).get('/api/v1/public/services/legacy-pentest');
    expect(res.status).toBe(200);
    expect(res.body.data.benefits).toBeUndefined();
    expect(res.body.data.methodology).toBeUndefined();
    expect(res.body.data.whyPartner).toBeUndefined();
    expect(res.body.data.deliverables).toContain('Legacy String Deliverable');
  });
});
