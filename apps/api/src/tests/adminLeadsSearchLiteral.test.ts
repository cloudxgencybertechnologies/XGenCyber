import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { Types } from 'mongoose';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { User, type UserDocument } from '../models/User.js';
import { Session } from '../models/Session.js';
import { Lead } from '../models/Lead.js';
import { AuditLog } from '../models/AuditLog.js';
import { createSession } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';

describe('ITEM 3: Search text treated as literal text in leads list and export ($literal: searchTarget)', () => {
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

    // Normal lead without special dollar strings
    await Lead.create({
      name: 'Normal User',
      email: 'normal@enterprise.com',
      company: 'Enterprise Corp',
      interestCategory: 'security',
      message: 'Standard inquiry without special characters.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash1', userAgent: 'agent1' },
      status: 'new',
      revision: 0,
      notes: [],
      expiresAt: new Date(Date.now() + 100000),
    });

    // Lead containing literal "$email" in message
    await Lead.create({
      name: 'Dollar Email Lead',
      email: 'dollar.email@target.com',
      company: 'Target Corp',
      interestCategory: 'security',
      message: 'Please review the $email template configuration.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash2', userAgent: 'agent2' },
      status: 'new',
      revision: 0,
      notes: [],
      expiresAt: new Date(Date.now() + 100000),
    });

    // Lead containing literal "$$ROOT" in message
    await Lead.create({
      name: 'Root Query Lead',
      email: 'root.lead@target.com',
      company: 'Target Corp',
      interestCategory: 'security',
      message: 'Inquiry regarding $$ROOT path security in database.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash3', userAgent: 'agent3' },
      status: 'new',
      revision: 0,
      notes: [],
      expiresAt: new Date(Date.now() + 100000),
    });

    // Lead containing literal "$name" in message
    await Lead.create({
      name: 'Dollar Name Lead',
      email: 'dollar.name@target.com',
      company: 'Target Corp',
      interestCategory: 'security',
      message: 'Kindly substitute the $name placeholder on invoice.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash4', userAgent: 'agent4' },
      status: 'new',
      revision: 0,
      notes: [],
      expiresAt: new Date(Date.now() + 100000),
    });
  });

  it('GET /admin/leads treats q = "$email", "$$ROOT", "$name" as literal text (0 matches for normal, 1 for match)', async () => {
    // 1. q = "$email"
    const resEmail = await request(app)
      .get('/api/v1/admin/leads')
      .query({ q: '$email' })
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);

    expect(resEmail.status).toBe(200);
    expect(resEmail.body.data.length).toBe(1);
    expect(resEmail.body.data[0].email).toBe('dollar.email@target.com');

    // 2. q = "$$ROOT"
    const resRoot = await request(app)
      .get('/api/v1/admin/leads')
      .query({ q: '$$ROOT' })
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);

    expect(resRoot.status).toBe(200);
    expect(resRoot.body.data.length).toBe(1);
    expect(resRoot.body.data[0].email).toBe('root.lead@target.com');

    // 3. q = "$name"
    const resName = await request(app)
      .get('/api/v1/admin/leads')
      .query({ q: '$name' })
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);

    expect(resName.status).toBe(200);
    expect(resName.body.data.length).toBe(1);
    expect(resName.body.data[0].email).toBe('dollar.name@target.com');
  });

  it('GET /admin/leads/export.csv treats q = "$email", "$$ROOT", "$name" as literal text', async () => {
    // Helper to count data rows in CSV (excluding header)
    const countDataRows = (csvText: string): number => {
      const text = csvText.startsWith('\uFEFF') ? csvText.slice(1) : csvText;
      const lines = text.trim().split('\r\n').filter(Boolean);
      return Math.max(0, lines.length - 1);
    };

    // 1. export q = "$email"
    const exportEmail = await request(app)
      .get('/api/v1/admin/leads/export.csv')
      .query({ q: '$email' })
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);

    expect(exportEmail.status).toBe(200);
    expect(countDataRows(exportEmail.text)).toBe(1);
    expect(exportEmail.text).toContain('dollar.email@target.com');
    expect(exportEmail.text).not.toContain('normal@enterprise.com');

    // 2. export q = "$$ROOT"
    const exportRoot = await request(app)
      .get('/api/v1/admin/leads/export.csv')
      .query({ q: '$$ROOT' })
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);

    expect(exportRoot.status).toBe(200);
    expect(countDataRows(exportRoot.text)).toBe(1);
    expect(exportRoot.text).toContain('root.lead@target.com');
    expect(exportRoot.text).not.toContain('normal@enterprise.com');

    // 3. export q = "$name"
    const exportName = await request(app)
      .get('/api/v1/admin/leads/export.csv')
      .query({ q: '$name' })
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);

    expect(exportName.status).toBe(200);
    expect(countDataRows(exportName.text)).toBe(1);
    expect(exportName.text).toContain('dollar.name@target.com');
    expect(exportName.text).not.toContain('normal@enterprise.com');
  });
});
