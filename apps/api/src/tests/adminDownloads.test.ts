import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { Types } from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { User, type UserDocument } from '../models/User.js';
import { Session } from '../models/Session.js';
import { Download } from '../models/Download.js';
import { AuditLog } from '../models/AuditLog.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';

describe('Admin Downloads Management Routes (M12-3.3)', () => {
  let dbHandle: TestDatabaseHandle;
  const tempUploads = path.join(os.tmpdir(), `test-uploads-${Date.now()}`);
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1, UPLOADS_DIR: tempUploads };
  let app: Express;
  const cookieName = getSessionCookieName(testEnv);
  const adminOrigin = testEnv.ADMIN_ORIGIN;

  let activeAdminUser: UserDocument;
  let authCookie: string;
  let csrfToken: string;
  let revalidateMock: ReturnType<typeof vi.fn>;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await User.createIndexes();
    await Session.createIndexes();
    await Download.createIndexes();
    await AuditLog.createIndexes();
  });

  afterAll(async () => {
    try {
      if (fs.existsSync(tempUploads)) {
        fs.rmSync(tempUploads, { recursive: true, force: true });
      }
    } catch {
      // ignore cleanup
    }
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    revalidateMock = vi.fn().mockResolvedValue(undefined);
    app = createApp({
      env: testEnv,
      revalidationClient: { revalidate: revalidateMock },
    });
    await User.deleteMany({});
    await Session.deleteMany({});
    await Download.deleteMany({});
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
    csrfToken = computeCsrfToken(sessionRes.session.sessionIdHash, String(activeAdminUser._id), testEnv.SESSION_SECRET);
  });

  it('requires authentication, origin, and CSRF token on mutating endpoints', async () => {
    // Unauthenticated (with valid admin origin)
    const unauthRes = await request(app)
      .post('/api/v1/admin/downloads')
      .set('Origin', adminOrigin)
      .send({
        title: 'Unauth Download',
        description: 'Desc',
        category: 'guide',
      });
    expect(unauthRes.status).toBe(401);

    // Missing CSRF
    const noCsrfRes = await request(app)
      .post('/api/v1/admin/downloads')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .send({
        title: 'No CSRF Download',
        description: 'Desc',
        category: 'guide',
      });
    expect(noCsrfRes.status).toBe(403);
  });

  it('creates a download in draft status and prevents duplicate slugs', async () => {
    const res = await request(app)
      .post('/api/v1/admin/downloads')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({
        title: 'Linux Hardening Checklist',
        slug: 'linux-hardening-checklist',
        description: 'Defensive checklist for Linux systems.',
        category: 'checklist',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.slug).toBe('linux-hardening-checklist');
    expect(res.body.data.status).toBe('draft');
    expect(res.body.data.file).toBeUndefined();

    // Duplicate slug returns 409
    const dupRes = await request(app)
      .post('/api/v1/admin/downloads')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({
        title: 'Another Hardening Checklist',
        slug: 'linux-hardening-checklist',
        description: 'Another description.',
        category: 'guide',
      });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe(ErrorCodes.CONFLICT);
  });

  it('uploads valid PDF file via multipart and derives metadata correctly', async () => {
    const download = await Download.create({
      title: 'OWASP Guide',
      slug: 'owasp-guide',
      description: 'Practical OWASP guidance.',
      category: 'guide',
      status: 'draft',
    });

    const pdfContent = Buffer.from('%PDF-1.7\nSample valid PDF content for security audit');
    const uploadRes = await request(app)
      .post(`/api/v1/admin/downloads/${download._id}/file`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .attach('file', pdfContent, 'owasp-guide.pdf');

    expect(uploadRes.status).toBe(200);
    expect(uploadRes.body.data.file).toBeDefined();
    expect(uploadRes.body.data.file.ext).toBe('.pdf');
    expect(uploadRes.body.data.file.mime).toBe('application/pdf');
    expect(uploadRes.body.data.file.sizeBytes).toBe(pdfContent.length);

    // Verify stored file on disk
    const storedName = uploadRes.body.data.file.storedName;
    expect(fs.existsSync(path.join(tempUploads, storedName))).toBe(true);
  });

  it('rejects disallowed file extensions (.exe, .svg) and content mismatches', async () => {
    const download = await Download.create({
      title: 'Bad File Download',
      slug: 'bad-file',
      description: 'Attempting invalid file.',
      category: 'tool',
      status: 'draft',
    });

    // Disallowed extension
    const exeRes = await request(app)
      .post(`/api/v1/admin/downloads/${download._id}/file`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .attach('file', Buffer.from('binary-content'), 'malware.exe');
    expect(exeRes.status).toBe(400);

    // Extension / magic mismatch: .pdf containing random non-PDF bytes
    const fakePdfRes = await request(app)
      .post(`/api/v1/admin/downloads/${download._id}/file`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .attach('file', Buffer.from('NOT A PDF'), 'fake.pdf');
    expect(fakePdfRes.status).toBe(400);
    expect(fakePdfRes.body.error.message).toMatch(/header/i);

    // Executable disguised as .txt
    const peDisguised = Buffer.from([0x4d, 0x5a, 0x90, 0x00]); // MZ header
    const peRes = await request(app)
      .post(`/api/v1/admin/downloads/${download._id}/file`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .attach('file', peDisguised, 'safe.txt');
    expect(peRes.status).toBe(400);
    expect(peRes.body.error.message).toMatch(/executable/i);
  });

  it('publish requires file, unpublish sets draft, delete cleans up disk', async () => {
    const download = await Download.create({
      title: 'Lifecycle Test',
      slug: 'lifecycle-test',
      description: 'Testing publish and delete.',
      category: 'template',
      status: 'draft',
    });

    // 1. Publish without file is rejected (400)
    const pubNoFile = await request(app)
      .post(`/api/v1/admin/downloads/${download._id}/publish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);
    expect(pubNoFile.status).toBe(400);
    expect(pubNoFile.body.error.message).toMatch(/file/i);

    // 2. Upload file
    const docxContent = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]); // PK header
    await request(app)
      .post(`/api/v1/admin/downloads/${download._id}/file`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .attach('file', docxContent, 'report.docx');

    // 3. Publish succeeds
    const pubRes = await request(app)
      .post(`/api/v1/admin/downloads/${download._id}/publish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.status).toBe('published');
    expect(revalidateMock).toHaveBeenCalled();

    // 4. Unpublish succeeds
    const unpubRes = await request(app)
      .post(`/api/v1/admin/downloads/${download._id}/unpublish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);
    expect(unpubRes.status).toBe(200);
    expect(unpubRes.body.data.status).toBe('draft');

    // 5. Delete removes file from disk
    const updated = await Download.findById(download._id);
    const storedName = updated?.file?.storedName;
    expect(storedName).toBeDefined();
    expect(fs.existsSync(path.join(tempUploads, storedName!))).toBe(true);

    const delRes = await request(app)
      .delete(`/api/v1/admin/downloads/${download._id}`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);
    expect(delRes.status).toBe(200);
    expect(fs.existsSync(path.join(tempUploads, storedName!))).toBe(false);
  });
});
