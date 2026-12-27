import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { Types } from 'mongoose';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { User, type UserDocument } from '../models/User.js';
import { Session } from '../models/Session.js';
import { Lead } from '../models/Lead.js';
import { Service } from '../models/Service.js';
import { AuditLog } from '../models/AuditLog.js';
import { createSession } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';

describe('ITEM H: Admin Dashboard and Audit Viewer', () => {
  let dbHandle: TestDatabaseHandle;
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1 };
  let app: Express;
  const cookieName = getSessionCookieName(testEnv);
  const adminOrigin = testEnv.ADMIN_ORIGIN;

  let activeAdminUser: UserDocument;
  let authCookie: string;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await User.createIndexes();
    await Session.createIndexes();
    await Lead.createIndexes();
    await Service.createIndexes();
    await AuditLog.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    app = createApp({ env: testEnv });
    await User.deleteMany({});
    await Session.deleteMany({});
    await Lead.deleteMany({});
    await Service.deleteMany({});
    await dbHandle.connection.collection('auditlogs').deleteMany({});

    activeAdminUser = await User.create({
      email: 'admin@example.com',
      name: 'Admin Tester',
      role: 'admin',
      passwordHash: 'dummyhash',
      isActive: true,
      mfa: { enabled: true, secretEnc: 'enc' },
    });

    const sessionRes = await createSession({
      userId: activeAdminUser._id as Types.ObjectId,
      stage: 'authenticated',
      ipHash: 'ip-hash',
      userAgent: 'TestAgent',
    });

    authCookie = `${cookieName}=${sessionRes.sessionToken}`;
  });

  describe('GET /admin/dashboard', () => {
    it('enforces 401 unauthenticated and 403 pending_mfa on dashboard', async () => {
      // 1. Unauthenticated
      const unauth = await request(app).get('/api/v1/admin/dashboard').set('Origin', adminOrigin);
      expect(unauth.status).toBe(401);
      expect(unauth.body.error.code).toBe(ErrorCodes.UNAUTHENTICATED);

      // 2. Pending MFA
      const { sessionToken: pendingToken } = await createSession({
        userId: activeAdminUser._id as Types.ObjectId,
        stage: 'pending_mfa',
        ipHash: 'ip-hash',
        userAgent: 'TestAgent',
      });
      const pendingRes = await request(app)
        .get('/api/v1/admin/dashboard')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${pendingToken}`);
      expect(pendingRes.status).toBe(403);
      expect(pendingRes.body.error.code).toBe(ErrorCodes.MFA_REQUIRED);
    });

    it('returns ONLY the 4 specified keys with exact aggregated metrics (D9)', async () => {
      // Create leads
      const now = Date.now();
      await Lead.create({
        name: 'Lead 1',
        email: 'lead1@example.com',
        interestCategory: 'security',
        message: 'Message 1 with sufficient characters.',
        consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
        source: { page: '/contact', ipHash: 'h1', userAgent: 'a1' },
        status: 'new',
        revision: 0,
        createdAt: new Date(now - 1000), // recent
        expiresAt: new Date(now + 100000),
      });

      await Lead.create({
        name: 'Lead 2',
        email: 'lead2@example.com',
        interestCategory: 'ai',
        message: 'Message 2 with sufficient characters.',
        consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
        source: { page: '/contact', ipHash: 'h2', userAgent: 'a2' },
        status: 'contacted',
        revision: 0,
        createdAt: new Date(now - 10 * 86400 * 1000), // 10 days ago (within 30 days)
        expiresAt: new Date(now + 100000),
      });

      await Lead.create({
        name: 'Old Lead',
        email: 'old@example.com',
        interestCategory: 'security',
        message: 'Message 3 with sufficient characters.',
        consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
        source: { page: '/contact', ipHash: 'h3', userAgent: 'a3' },
        status: 'new',
        revision: 0,
        createdAt: new Date(now - 45 * 86400 * 1000), // 45 days ago (older than 30 days)
        expiresAt: new Date(now + 100000),
      });

      // Create services
      await Service.create({
        title: 'Pub Service 1',
        slug: 'pub-1',
        category: 'security',
        group: new Types.ObjectId(),
        iconKey: 'shield-check',
        summary: 'Summary with at least twenty characters.',
        overview: ['Overview paragraph 1 with sufficient detail.'],
        status: 'published',
        order: 1,
        revision: 0,
      });

      await Service.create({
        title: 'Draft Service 1',
        slug: 'draft-1',
        category: 'ai',
        group: new Types.ObjectId(),
        iconKey: 'bot',
        summary: 'Summary 2 with at least twenty characters.',
        overview: ['Overview paragraph 1 with sufficient detail.'],
        status: 'draft',
        order: 2,
        revision: 0,
      });

      // Create audit logs
      for (let i = 1; i <= 7; i++) {
        await AuditLog.create({
          actor: activeAdminUser._id,
          action: `action.${i}`,
          entityType: 'Service',
          entityId: 'id',
          ipHash: 'ip',
          userAgent: 'agent',
          at: new Date(now - i * 1000),
        });
      }

      const res = await request(app)
        .get('/api/v1/admin/dashboard')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie);

      expect(res.status).toBe(200);

      // Verify STRICT key whitelist on response data (D9: "dashboard returns ONLY newLeads, leadsLast30Days, servicesByStatus {published, draft}, recentAudit [{action, entityType, at}]")
      const expectedKeys = ['newLeads', 'leadsLast30Days', 'servicesByStatus', 'recentAudit'].sort();
      expect(Object.keys(res.body.data).sort()).toEqual(expectedKeys);

      expect(res.body.data.newLeads).toBe(2); // Lead 1 + Old Lead
      expect(res.body.data.leadsLast30Days).toBe(2); // Lead 1 + Lead 2
      expect(res.body.data.servicesByStatus).toEqual({
        published: 1,
        draft: 1,
      });

      // Recent audit capped at 5
      expect(res.body.data.recentAudit.length).toBe(5);
      expect(Object.keys(res.body.data.recentAudit[0]).sort()).toEqual(['action', 'at', 'entityType'].sort());
    });
  });

  describe('GET /admin/audit-logs', () => {
    it('enforces 401 unauthenticated and 403 pending_mfa on audit-logs', async () => {
      // 1. Unauthenticated
      const unauth = await request(app).get('/api/v1/admin/audit-logs').set('Origin', adminOrigin);
      expect(unauth.status).toBe(401);
      expect(unauth.body.error.code).toBe(ErrorCodes.UNAUTHENTICATED);

      // 2. Pending MFA
      const { sessionToken: pendingToken } = await createSession({
        userId: activeAdminUser._id as Types.ObjectId,
        stage: 'pending_mfa',
        ipHash: 'ip-hash',
        userAgent: 'TestAgent',
      });
      const pendingRes = await request(app)
        .get('/api/v1/admin/audit-logs')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${pendingToken}`);
      expect(pendingRes.status).toBe(403);
      expect(pendingRes.body.error.code).toBe(ErrorCodes.MFA_REQUIRED);
    });

    it('returns paginated audit logs with filters (entityType, actor, date range)', async () => {
      const otherUser = await User.create({
        email: 'other@example.com',
        name: 'Other Admin',
        role: 'admin',
        passwordHash: 'dummyhash',
        isActive: true,
        mfa: { enabled: true, secretEnc: 'enc' },
      });

      const t1 = new Date('2026-10-01T10:00:00.000Z');
      const t2 = new Date('2026-10-02T10:00:00.000Z');

      await AuditLog.create({
        actor: activeAdminUser._id,
        action: 'service.create',
        entityType: 'Service',
        entityId: 's1',
        changes: [{ field: 'title', to: 'New Title' }],
        ipHash: 'sensitive-ip-1',
        userAgent: 'Sensitive-Agent-1',
        at: t1,
      });

      await AuditLog.create({
        actor: otherUser._id,
        action: 'team.create',
        entityType: 'TeamMember',
        entityId: 't1',
        changes: [{ field: 'name', to: 'Ada' }],
        ipHash: 'sensitive-ip-2',
        userAgent: 'Sensitive-Agent-2',
        at: t2,
      });

      // 1. List all
      const allRes = await request(app)
        .get('/api/v1/admin/audit-logs')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie);
      expect(allRes.status).toBe(200);
      expect(allRes.body.data.length).toBe(2);
      expect(allRes.body.meta.total).toBe(2);

      // 2. Filter by entityType
      const typeRes = await request(app)
        .get('/api/v1/admin/audit-logs?entityType=Service')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie);
      expect(typeRes.status).toBe(200);
      expect(typeRes.body.data.length).toBe(1);
      expect(typeRes.body.data[0].entityType).toBe('Service');

      // 3. Filter by actor
      const actorRes = await request(app)
        .get(`/api/v1/admin/audit-logs?actor=${otherUser._id}`)
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie);
      expect(actorRes.status).toBe(200);
      expect(actorRes.body.data.length).toBe(1);
      expect(actorRes.body.data[0].actor).toBe(String(otherUser._id));

      // 4. Invalid date range from > to -> 400
      const badDate = await request(app)
        .get('/api/v1/admin/audit-logs?from=2026-10-10&to=2026-10-01')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie);
      expect(badDate.status).toBe(400);
      expect(badDate.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    });

    it('performs deep key scan asserting ipHash, userAgent, passwordHash are NEVER present (SEC-071, D9)', async () => {
      await AuditLog.create({
        actor: activeAdminUser._id,
        action: 'setting.update',
        entityType: 'Setting',
        entityId: 'site.contact',
        changes: [{ field: 'value', to: 'test' }],
        ipHash: 'very-secret-ip-hash',
        userAgent: 'Secret-User-Agent-String/1.0',
        at: new Date(),
      });

      const res = await request(app)
        .get('/api/v1/admin/audit-logs')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie);

      expect(res.status).toBe(200);
      const json = JSON.stringify(res.body);

      // Deep string check
      expect(json).not.toContain('very-secret-ip-hash');
      expect(json).not.toContain('Secret-User-Agent-String');

      // Recursive key check function
      function assertNoForbiddenKeys(obj: unknown) {
        if (!obj || typeof obj !== 'object') return;
        const forbiddenKeys = ['ipHash', 'userAgent', 'passwordHash', 'mfa', 'secretEnc', 'recoveryCodeHashes'];
        const record = obj as Record<string, unknown>;
        for (const key of Object.keys(record)) {
          expect(forbiddenKeys).not.toContain(key);
          assertNoForbiddenKeys(record[key]);
        }
      }

      assertNoForbiddenKeys(res.body);
    });
  });
});
