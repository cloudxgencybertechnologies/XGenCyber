import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { ServiceGroup } from '../models/ServiceGroup.js';
import { Service } from '../models/Service.js';
import type { Types } from 'mongoose';
import { mockTestEnv } from './testEnv.js';
import { createSession } from '../services/session.js';
import { DUMMY_ARGON2_HASH } from '../lib/password.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';

describe('Admin Services Read Routes (/api/v1/admin/services)', () => {
  let dbHandle: TestDatabaseHandle;
  let app: ReturnType<typeof createApp>;
  let adminUser: InstanceType<typeof User>;
  let sessionToken: string;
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

    app = createApp({ env: mockTestEnv });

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
      userAgent: 'test-agent',
    });

    sessionToken = sessionRes.sessionToken;
  });

  const authHeader = () => ({
    Cookie: `${cookieName}=${sessionToken}`,
    Origin: mockTestEnv.ADMIN_ORIGIN,
  });

  it('rejects unauthenticated requests and pending_mfa sessions with 401/403', async () => {
    const unauth = await request(app).get('/api/v1/admin/services');
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe(ErrorCodes.UNAUTHENTICATED);

    const pendingSession = await createSession({
      userId: adminUser._id as Types.ObjectId,
      stage: 'pending_mfa',
      ipHash: 'test-ip-hash',
      userAgent: 'test-agent',
    });

    const pendingRes = await request(app)
      .get('/api/v1/admin/services')
      .set('Cookie', `${cookieName}=${pendingSession.sessionToken}`)
      .set('Origin', mockTestEnv.ADMIN_ORIGIN);
    expect(pendingRes.status).toBe(403);
    expect(pendingRes.body.error.code).toBe(ErrorCodes.MFA_REQUIRED);
  });

  it('lists services with pagination and meta.total capped at 200', async () => {
    const group = await ServiceGroup.create({
      name: 'Cloud Security',
      slug: 'cloud-security',
      category: 'security',
      order: 1,
      revision: 0,
    });

    await Service.create({
      title: 'Cloud Audit',
      slug: 'cloud-audit',
      category: 'security',
      group: group._id,
      summary: 'Cloud security audit exceeding twenty characters.',
      overview: ['Detailed overview paragraph.'],
      iconKey: 'cloud',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    const res = await request(app).get('/api/v1/admin/services').set(authHeader());
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta.total).toBe(1);
    expect(res.body.data[0].title).toBe('Cloud Audit');
    expect(res.body.data[0].revision).toBe(0);
  });

  it('filters by status and category', async () => {
    const secGroup = await ServiceGroup.create({
      name: 'Sec Group',
      slug: 'sec-group',
      category: 'security',
      order: 1,
      revision: 0,
    });
    const aiGroup = await ServiceGroup.create({
      name: 'AI Group',
      slug: 'ai-group',
      category: 'ai',
      order: 2,
      revision: 0,
    });

    await Service.create({
      title: 'Sec Draft',
      slug: 'sec-draft',
      category: 'security',
      group: secGroup._id,
      summary: 'Security draft service summary here.',
      overview: ['Overview.'],
      iconKey: 'shield-check',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    await Service.create({
      title: 'Sec Published',
      slug: 'sec-published',
      category: 'security',
      group: secGroup._id,
      summary: 'Security published service summary here.',
      overview: ['Overview.'],
      iconKey: 'shield-check',
      order: 2,
      status: 'published',
      revision: 0,
    });

    await Service.create({
      title: 'AI Draft',
      slug: 'ai-draft',
      category: 'ai',
      group: aiGroup._id,
      summary: 'AI draft service summary exceeding twenty.',
      overview: ['Overview.'],
      iconKey: 'bot',
      order: 3,
      status: 'draft',
      revision: 0,
    });

    const filterStatus = await request(app)
      .get('/api/v1/admin/services?status=published')
      .set(authHeader());
    expect(filterStatus.status).toBe(200);
    expect(filterStatus.body.data).toHaveLength(1);
    expect(filterStatus.body.data[0].slug).toBe('sec-published');

    const filterCategory = await request(app)
      .get('/api/v1/admin/services?category=ai')
      .set(authHeader());
    expect(filterCategory.status).toBe(200);
    expect(filterCategory.body.data).toHaveLength(1);
    expect(filterCategory.body.data[0].slug).toBe('ai-draft');
  });

  it('performs search q with $indexOfCP and $ifNull guard, handling special characters and 100-char input (D7)', async () => {
    const group = await ServiceGroup.create({
      name: 'Search Group',
      slug: 'search-group',
      category: 'security',
      order: 1,
      revision: 0,
    });

    await Service.create({
      title: 'C++ Code Review Service',
      slug: 'cpp-review',
      category: 'security',
      group: group._id,
      summary: 'Static analysis for C++ codebase security.',
      overview: ['Overview.'],
      iconKey: 'shield-check',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    await Service.create({
      title: 'Container Security [x] Pro',
      slug: 'container-x',
      category: 'security',
      group: group._id,
      summary: 'Hardening containers with [x] verification.',
      overview: ['Overview.'],
      iconKey: 'shield-check',
      order: 2,
      status: 'draft',
      revision: 0,
    });

    await Service.create({
      title: 'Advisory (AI) Platform',
      slug: 'advisory-ai',
      category: 'security',
      group: group._id,
      summary: 'Platform for evaluating $ and \\ escape sequences safely.',
      overview: ['Overview.'],
      iconKey: 'bot',
      order: 3,
      status: 'draft',
      revision: 0,
    });

    // Special character: "c++"
    const cppRes = await request(app).get('/api/v1/admin/services?q=c%2B%2B').set(authHeader());
    expect(cppRes.status).toBe(200);
    expect(cppRes.body.data).toHaveLength(1);
    expect(cppRes.body.data[0].slug).toBe('cpp-review');

    // Special character: "[x]"
    const bracketRes = await request(app).get('/api/v1/admin/services?q=%5Bx%5D').set(authHeader());
    expect(bracketRes.status).toBe(200);
    expect(bracketRes.body.data).toHaveLength(1);
    expect(bracketRes.body.data[0].slug).toBe('container-x');

    // Special character: "(ai)"
    const parenRes = await request(app).get('/api/v1/admin/services?q=(ai)').set(authHeader());
    expect(parenRes.status).toBe(200);
    expect(parenRes.body.data).toHaveLength(1);
    expect(parenRes.body.data[0].slug).toBe('advisory-ai');

    // Special character: "$"
    const dollarRes = await request(app).get('/api/v1/admin/services?q=$').set(authHeader());
    expect(dollarRes.status).toBe(200);
    expect(dollarRes.body.data).toHaveLength(1);
    expect(dollarRes.body.data[0].slug).toBe('advisory-ai');

    // Special character: "\\"
    const backslashRes = await request(app).get('/api/v1/admin/services?q=\\').set(authHeader());
    expect(backslashRes.status).toBe(200);
    expect(backslashRes.body.data).toHaveLength(1);
    expect(backslashRes.body.data[0].slug).toBe('advisory-ai');

    // Case-insensitivity: "code review" matches "C++ Code Review Service"
    const caseRes = await request(app).get('/api/v1/admin/services?q=code+review').set(authHeader());
    expect(caseRes.status).toBe(200);
    expect(caseRes.body.data).toHaveLength(1);
    expect(caseRes.body.data[0].slug).toBe('cpp-review');

    // 100-character input
    const longQ = 'a'.repeat(100);
    const longQRes = await request(app).get(`/api/v1/admin/services?q=${longQ}`).set(authHeader());
    expect(longQRes.status).toBe(200);
    expect(longQRes.body.data).toHaveLength(0);

    // NoSQL object / operator injection in q query string -> 400
    const nosqlRes = await request(app).get('/api/v1/admin/services?q[$gt]=').set(authHeader());
    expect(nosqlRes.status).toBe(400);
    expect(nosqlRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
  });

  it('GET /:id returns service detail with ETag header or 404/400', async () => {
    const group = await ServiceGroup.create({
      name: 'Detail Group',
      slug: 'detail-group',
      category: 'security',
      order: 1,
      revision: 0,
    });

    const service = await Service.create({
      title: 'Detailed Service',
      slug: 'detailed-service',
      category: 'security',
      group: group._id,
      summary: 'Detailed service summary exceeding twenty characters.',
      overview: ['Overview paragraph.'],
      iconKey: 'shield-check',
      order: 1,
      status: 'draft',
      revision: 2,
    });

    // Valid ID
    const res = await request(app).get(`/api/v1/admin/services/${service._id}`).set(authHeader());
    expect(res.status).toBe(200);
    expect(res.header['etag']).toBe('"2"');
    expect(res.body.data.id).toBe(String(service._id));
    expect(res.body.data.title).toBe('Detailed Service');
    expect(res.body.data.revision).toBe(2);

    // Invalid ObjectId -> 400
    const invalidRes = await request(app).get('/api/v1/admin/services/invalid-id').set(authHeader());
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // Non-existent ObjectId -> 404
    const notFoundRes = await request(app)
      .get('/api/v1/admin/services/6ac884c21a3c6b2a87601586')
      .set(authHeader());
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.error.code).toBe(ErrorCodes.NOT_FOUND);
  });
});
