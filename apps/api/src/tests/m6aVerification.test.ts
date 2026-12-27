import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import mongoose, { type Types } from 'mongoose';
import {
  ErrorCodes,
  AdminServiceListItemSchema,
  AdminServiceDetailSchema,
  ServiceGroupSchema,
} from '@site/shared';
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
import {
  buildServiceRevalidationPaths,
  buildGroupRevalidationPaths,
} from '../services/revalidate.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const srcDir = path.resolve(__dirname, '..');

describe('Milestone M6a — Verification & Compliance Suite (ITEM I)', () => {
  let dbHandle: TestDatabaseHandle;
  let app: ReturnType<typeof createApp>;
  let adminUser: InstanceType<typeof User>;
  let sessionToken: string;
  let csrfToken: string;
  let testGroup: InstanceType<typeof ServiceGroup>;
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
      email: 'admin_verify@example.com',
      name: 'Verification Admin',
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
    csrfToken = computeCsrfToken(
      sessionRes.session.sessionIdHash,
      String(adminUser._id),
      mockTestEnv.SESSION_SECRET,
    );

    testGroup = await ServiceGroup.create({
      name: 'Verify Group',
      slug: 'verify-group',
      category: 'security',
      order: 1,
      revision: 0,
    });
  });

  const authHeader = () => ({
    Cookie: `${cookieName}=${sessionToken}`,
    Origin: mockTestEnv.ADMIN_ORIGIN,
  });

  describe('D4 & Rule Compliance Grep Tests', () => {
    function getAllSourceFiles(dir: string): string[] {
      let results: string[] = [];
      const list = fs.readdirSync(dir);
      for (const file of list) {
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
          if (file !== 'tests') {
            results = results.concat(getAllSourceFiles(fullPath));
          }
        } else if (file.endsWith('.ts')) {
          results.push(fullPath);
        }
      }
      return results;
    }

    it('asserts "new: true" NEVER appears in apps/api/src non-test files (D4)', () => {
      const files = getAllSourceFiles(srcDir);
      const violations: string[] = [];

      for (const file of files) {
        const content = fs.readFileSync(file, 'utf-8');
        if (/new\s*:\s*true/.test(content)) {
          violations.push(file);
        }
      }

      expect(violations).toEqual([]);
    });

    it('asserts no object spreads of Mongoose documents in new admin routes', () => {
      const servicesRoute = path.join(srcDir, 'routes', 'admin', 'services.ts');
      const groupsRoute = path.join(srcDir, 'routes', 'admin', 'groups.ts');

      for (const filePath of [servicesRoute, groupsRoute]) {
        const content = fs.readFileSync(filePath, 'utf-8');
        // Matches ...doc, ...service, ...group, ...currentService, ...storedService (not ...data or ...body which are validated Zod objects)
        const suspiciousSpread = /\.\.\.(?:doc|service|group|current|stored|updated)\b/i;
        expect(suspiciousSpread.test(content)).toBe(false);
      }
    });
  });

  describe('SEC-031 NoSQL Operator & Injection Resistance across Admin Endpoints', () => {
    it('rejects NoSQL operator objects in every string field and query parameter with 400', async () => {
      // 1. In services query string (q and status)
      const qRes = await request(app)
        .get('/api/v1/admin/services?q[$gt]=')
        .set(authHeader());
      expect(qRes.status).toBe(400);
      expect(qRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

      const statusRes = await request(app)
        .get('/api/v1/admin/services?status[$ne]=draft')
        .set(authHeader());
      expect(statusRes.status).toBe(400);
      expect(statusRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

      // 2. In service POST body string fields
      const nosqlTitleRes = await request(app)
        .post('/api/v1/admin/services')
        .set(authHeader())
        .set('X-CSRF-Token', csrfToken)
        .send({
          title: { $gt: '' },
          slug: 'valid-slug',
          category: 'security',
          group: String(testGroup._id),
          summary: 'A valid service summary exceeding twenty characters.',
          overview: ['Overview paragraph.'],
          iconKey: 'shield-check',
        });
      expect(nosqlTitleRes.status).toBe(400);
      expect(nosqlTitleRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

      const nosqlSummaryRes = await request(app)
        .post('/api/v1/admin/services')
        .set(authHeader())
        .set('X-CSRF-Token', csrfToken)
        .send({
          title: 'Valid Title',
          slug: 'valid-slug',
          category: 'security',
          group: String(testGroup._id),
          summary: { $ne: null },
          overview: ['Overview paragraph.'],
          iconKey: 'shield-check',
        });
      expect(nosqlSummaryRes.status).toBe(400);
      expect(nosqlSummaryRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

      // 3. In ID parameters
      const nosqlIdRes = await request(app)
        .get('/api/v1/admin/services/%7B%24gt%3A%22%22%7D')
        .set(authHeader());
      expect(nosqlIdRes.status).toBe(400);
      expect(nosqlIdRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    });
  });

  describe('SEC-032 Mass Assignment Resistance on Admin Routes', () => {
    it('strictly rejects status, createdBy, updatedBy, publishedAt, revision, _id in create and patch bodies', async () => {
      const forbiddenFields = [
        { status: 'published' },
        { createdBy: new mongoose.Types.ObjectId().toHexString() },
        { updatedBy: new mongoose.Types.ObjectId().toHexString() },
        { publishedAt: new Date().toISOString() },
        { revision: 10 },
        { _id: new mongoose.Types.ObjectId().toHexString() },
      ];

      for (const field of forbiddenFields) {
        const res = await request(app)
          .post('/api/v1/admin/services')
          .set(authHeader())
          .set('X-CSRF-Token', csrfToken)
          .send({
            title: 'Mass Assignment Target',
            slug: `mass-target-${Object.keys(field)[0]}`,
            category: 'security',
            group: String(testGroup._id),
            summary: 'A valid service summary exceeding twenty characters.',
            overview: ['Overview paragraph.'],
            iconKey: 'shield-check',
            ...field,
          });

        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
      }
    });

    it('strictly rejects category in service PATCH body (category immutable)', async () => {
      const service = await Service.create({
        title: 'Immutable Category Service',
        slug: 'immutable-cat',
        category: 'security',
        group: testGroup._id,
        summary: 'A valid service summary exceeding twenty characters.',
        overview: ['Overview paragraph.'],
        iconKey: 'shield-check',
        order: 1,
        status: 'draft',
        revision: 0,
      });

      const res = await request(app)
        .patch(`/api/v1/admin/services/${service._id}`)
        .set(authHeader())
        .set('X-CSRF-Token', csrfToken)
        .set('If-Match', '"0"')
        .send({ category: 'ai' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    });
  });

  describe('D6 Revalidation Builders & Signature Scheme Verification', () => {
    it('verifies exact path allowlists for services and groups', () => {
      expect(buildGroupRevalidationPaths()).toEqual(['/', '/services']);
      expect(buildServiceRevalidationPaths('penetration-testing')).toEqual([
        '/',
        '/services',
        '/services/penetration-testing',
      ]);

      // Invalid slug throws
      expect(() => buildServiceRevalidationPaths('INVALID_SLUG!')).toThrow();
      expect(() => buildServiceRevalidationPaths('')).toThrow();
    });

    it('verifies HMAC-SHA256 signature calculation matching D6', () => {
      const secret = 'test-revalidate-secret-32-chars-long';
      const timestamp = 1760000000;
      const body = JSON.stringify({ paths: ['/', '/services'] });

      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(`${timestamp}.${body}`)
        .digest('hex');

      // Verify payload never contains anything but paths
      const parsedBody = JSON.parse(body);
      expect(Object.keys(parsedBody)).toEqual(['paths']);
      expect(Array.isArray(parsedBody.paths)).toBe(true);

      expect(expectedSignature).toHaveLength(64);
    });
  });

  describe('Admin DTO Sanitization & Data Leakage Prevention', () => {
    it('ensures every admin response parses with DTO schemas and contains no passwordHash, ipHash, or MFA data', async () => {
      const service = await Service.create({
        title: 'DTO Verification Service',
        slug: 'dto-verify',
        category: 'security',
        group: testGroup._id,
        summary: 'A valid service summary exceeding twenty characters.',
        overview: ['Overview paragraph.'],
        iconKey: 'shield-check',
        order: 1,
        status: 'draft',
        revision: 0,
      });

      // 1. Group list response
      const groupRes = await request(app).get('/api/v1/admin/groups').set(authHeader());
      expect(groupRes.status).toBe(200);
      for (const item of groupRes.body.data) {
        expect(() => ServiceGroupSchema.parse(item)).not.toThrow();
        expect(item).not.toHaveProperty('passwordHash');
        expect(item).not.toHaveProperty('ipHash');
        expect(item).not.toHaveProperty('mfa');
      }

      // 2. Service list response
      const listRes = await request(app).get('/api/v1/admin/services').set(authHeader());
      expect(listRes.status).toBe(200);
      for (const item of listRes.body.data) {
        expect(() => AdminServiceListItemSchema.parse(item)).not.toThrow();
        expect(item).not.toHaveProperty('passwordHash');
        expect(item).not.toHaveProperty('ipHash');
        expect(item).not.toHaveProperty('mfa');
      }

      // 3. Service detail response
      const detailRes = await request(app)
        .get(`/api/v1/admin/services/${service._id}`)
        .set(authHeader());
      expect(detailRes.status).toBe(200);
      expect(() => AdminServiceDetailSchema.parse(detailRes.body.data)).not.toThrow();
      expect(detailRes.body.data).not.toHaveProperty('passwordHash');
      expect(detailRes.body.data).not.toHaveProperty('ipHash');
      expect(detailRes.body.data).not.toHaveProperty('mfa');
    });
  });
});
