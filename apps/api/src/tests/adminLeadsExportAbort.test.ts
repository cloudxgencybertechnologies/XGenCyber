import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { Types } from 'mongoose';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { User, type UserDocument } from '../models/User.js';
import { Session } from '../models/Session.js';
import { Lead } from '../models/Lead.js';
import { AuditLog, type IAuditLog } from '../models/AuditLog.js';
import { createSession } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { logger } from '../lib/logger.js';

describe('ITEM 4: CSV Export Abort Detection and Injectable Cap', () => {
  let dbHandle: TestDatabaseHandle;
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1 };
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
  });

  it('normal export of 1,500 leads returns all 1,500 data rows, no truncation, audit status completed', async () => {
    // 1. Seed 1,500 leads
    const batchSize = 500;
    for (let b = 0; b < 3; b++) {
      const batch = Array.from({ length: batchSize }, (_, i) => {
        const idx = b * batchSize + i;
        return {
          name: `BatchLead ${idx}`,
          email: `lead${idx}@enterprise.org`,
          company: 'Enterprise Corp',
          interestCategory: 'security' as const,
          message: `Inquiry message for lead ${idx}`,
          consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
          source: { page: '/contact', ipHash: 'hash', userAgent: 'agent' },
          status: 'new' as const,
          revision: 0,
          notes: [],
          expiresAt: new Date(Date.now() + 100000),
          createdAt: new Date(Date.now() - idx * 1000),
        };
      });
      await Lead.insertMany(batch);
    }

    const count = await Lead.countDocuments();
    expect(count).toBe(1500);

    // 2. Inject cap through options (e.g. 2,000)
    const app = createApp({
      env: testEnv,
      leadsOptions: { exportLimit: 2000 },
    });

    const res = await request(app)
      .get('/api/v1/admin/leads/export.csv')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');

    // Parse CSV lines
    const text = res.text.startsWith('\uFEFF') ? res.text.slice(1) : res.text;
    const lines = text.trim().split('\r\n').filter(Boolean);
    const dataRows = lines.length - 1; // Subtract 1 for header row
    expect(dataRows).toBe(1500);

    // Verify audit log status is 'completed' with bounded poll (max 5 s, 50 ms interval)
    let auditLog: IAuditLog | null = null;
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      auditLog = await AuditLog.findOne({ action: 'lead.export' }).lean();
      if (auditLog) break;
      await new Promise((r) => setTimeout(r, 50));
    }

    expect(auditLog).not.toBeNull();
    const exportChange = auditLog!.changes.find((c) => c.field === 'export');
    expect(exportChange).toBeDefined();
    const exportData = exportChange!.to as { status: string; rowCount: number };
    expect(exportData.status).toBe('completed');
    expect(exportData.rowCount).toBe(1500);
  });

  it('client destroying socket after first chunk produces audit status aborted and closes cursor without unhandled rejection', async () => {
    // Seed 200 leads to guarantee multi-chunk streaming
    const batch = Array.from({ length: 200 }, (_, i) => ({
      name: `AbortLead ${i}`,
      email: `abort${i}@enterprise.org`,
      company: 'Enterprise Corp',
      interestCategory: 'ai' as const,
      message: `A long inquiry text to make chunks large enough for streaming chunk detection: lead ${i} `.repeat(5),
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash', userAgent: 'agent' },
      status: 'new' as const,
      revision: 0,
      notes: [],
      expiresAt: new Date(Date.now() + 100000),
      createdAt: new Date(Date.now() - i * 1000),
    }));
    await Lead.insertMany(batch);

    // Spy on cursor close method
    const sampleCursor = Lead.find().cursor();
    const cursorProto = Object.getPrototypeOf(sampleCursor);
    const closeSpy = vi.spyOn(cursorProto, 'close');
    const warnSpy = vi.spyOn(logger, 'warn');
    const errorSpy = vi.spyOn(logger, 'error');

    const app = createApp({
      env: testEnv,
      leadsOptions: { exportLimit: 500 },
    });

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;

    try {
      await new Promise<void>((resolve) => {
        const req = http.request({
          hostname: '127.0.0.1',
          port,
          path: '/api/v1/admin/leads/export.csv',
          method: 'GET',
          headers: {
            Origin: adminOrigin,
            Cookie: authCookie,
          },
        });

        req.on('response', (res) => {
          res.once('data', () => {
            // Destroy socket immediately after the first chunk arrives
            req.destroy();
            resolve();
          });
        });

        req.on('error', () => {
          // Expected client-side socket destruction error
          resolve();
        });

        req.end();
      });

      // Poll briefly for server-side audit event to complete
      let auditLog: IAuditLog | null = null;
      for (let attempt = 0; attempt < 30; attempt++) {
        auditLog = await AuditLog.findOne({ action: 'lead.export' }).lean();
        if (auditLog) break;
        await new Promise((r) => setTimeout(r, 50));
      }

      expect(auditLog).not.toBeNull();
      const exportChange = auditLog!.changes.find((c) => c.field === 'export');
      expect(exportChange).toBeDefined();
      expect((exportChange!.to as { status: string }).status).toBe('aborted');
      expect(closeSpy).toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(
        expect.objectContaining({ reason: expect.any(String) }),
        'CSV export stream aborted by client',
      );
      expect(errorSpy).not.toHaveBeenCalledWith(
        expect.anything(),
        'Error during CSV stream export',
      );
    } finally {
      closeSpy.mockRestore();
      warnSpy.mockRestore();
      errorSpy.mockRestore();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('unexpected stream error logs at error level with stack trace and records aborted audit status', async () => {
    await Lead.create({
      name: 'ErrorLead',
      email: 'errorlead@enterprise.org',
      company: 'Enterprise Corp',
      interestCategory: 'ai',
      message: 'Inquiry message for error lead testing',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash', userAgent: 'agent' },
      status: 'new',
      revision: 0,
      notes: [],
      expiresAt: new Date(Date.now() + 100000),
    });

    const errorSpy = vi.spyOn(logger, 'error');

    const originalFind = Lead.find.bind(Lead);
    const mockFind = vi.spyOn(Lead, 'find').mockImplementation((...args: Parameters<typeof Lead.find>) => {
      const query = originalFind(...args);
      const originalCursor = query.cursor.bind(query);
      query.cursor = function (...cursorArgs: Parameters<typeof query.cursor>) {
        const cur = originalCursor(...cursorArgs);
        cur[Symbol.asyncIterator] = () => ({
          next: () => Promise.reject(new Error('Database cluster connection abruptly failed')),
          [Symbol.asyncIterator]() {
            return this;
          },
        });
        return cur;
      };
      return query;
    });

    try {
      const app = createApp({
        env: testEnv,
        leadsOptions: { exportLimit: 100 },
      });

      await request(app)
        .get('/api/v1/admin/leads/export.csv')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .catch(() => {});

      expect(errorSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          err: expect.objectContaining({ message: 'Database cluster connection abruptly failed' }),
        }),
        'Error during CSV stream export',
      );

      let auditLog: IAuditLog | null = null;
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        auditLog = await AuditLog.findOne({ action: 'lead.export' }).lean();
        if (auditLog) break;
        await new Promise((r) => setTimeout(r, 50));
      }

      expect(auditLog).not.toBeNull();
      const exportChange = auditLog!.changes.find((c) => c.field === 'export');
      expect((exportChange!.to as { status: string }).status).toBe('aborted');
    } finally {
      mockFind.mockRestore();
      errorSpy.mockRestore();
    }
  });
});
