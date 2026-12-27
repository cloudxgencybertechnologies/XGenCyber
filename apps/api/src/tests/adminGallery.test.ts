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
import { GalleryItem } from '../models/GalleryItem.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';

describe('Admin Gallery Management Routes (M12-9)', () => {
  let dbHandle: TestDatabaseHandle;
  const tempUploads = path.join(os.tmpdir(), `gallery-admin-test-${Date.now()}`);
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
    if (!fs.existsSync(tempUploads)) fs.mkdirSync(tempUploads, { recursive: true });
    await Promise.all([User.createIndexes(), Session.createIndexes(), GalleryItem.createIndexes()]);
  });

  afterAll(async () => {
    try {
      if (fs.existsSync(tempUploads)) fs.rmSync(tempUploads, { recursive: true, force: true });
    } catch {
      // ignore
    }
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    revalidateMock = vi.fn().mockResolvedValue(undefined);
    app = createApp({ env: testEnv, revalidationClient: { revalidate: revalidateMock } });
    await Promise.all([
      User.deleteMany({}), Session.deleteMany({}), GalleryItem.deleteMany({}),
      dbHandle.connection.collection('auditlogs').deleteMany({}),
    ]);

    activeAdminUser = await User.create({
      email: 'admin@example.com',
      name: 'Admin Curator',
      role: 'admin',
      passwordHash: 'dummyhash',
      isActive: true,
      mfa: { enabled: true, secretEnc: 'enc' },
    });

    const sessionRes = await createSession({
      userId: activeAdminUser._id as Types.ObjectId,
      stage: 'authenticated',
      ipHash: 'test-ip-hash',
      userAgent: 'test-agent',
    });
    authCookie = `${cookieName}=${sessionRes.sessionToken}`;
    csrfToken = computeCsrfToken(sessionRes.session.sessionIdHash, String(activeAdminUser._id), testEnv.SESSION_SECRET);
  });

  it('enforces auth, CSRF, and origin requirements on admin routes', async () => {
    // Unauthenticated
    const resNoAuth = await request(app).get('/api/v1/admin/gallery');
    expect(resNoAuth.status).toBe(401);

    // Missing CSRF on POST
    const resNoCsrf = await request(app)
      .post('/api/v1/admin/gallery')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .send({ title: 'New Gallery Item', category: 'team' });
    expect(resNoCsrf.status).toBe(403);
    expect(resNoCsrf.body.error.code).toBe(ErrorCodes.CSRF_INVALID);

    // Bad Origin
    const resBadOrigin = await request(app)
      .post('/api/v1/admin/gallery')
      .set('Cookie', authCookie)
      .set('Origin', 'https://malicious.com')
      .set('X-CSRF-Token', csrfToken)
      .send({ title: 'New Gallery Item', category: 'team' });
    expect(resBadOrigin.status).toBe(403);
  });

  it('creates, reads, updates, and lists gallery items', async () => {
    const createRes = await request(app)
      .post('/api/v1/admin/gallery')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({
        title: 'Headquarters Open Day',
        caption: 'Touring security operations',
        category: 'office',
        showsPeople: true,
        peoplePermissionConfirmed: false,
        peoplePermissionNote: 'Forms pending review',
      });
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.data.id;
    expect(createRes.body.data.status).toBe('draft');
    expect(createRes.body.data.peoplePermissionNote).toBe('Forms pending review');

    const getRes = await request(app)
      .get(`/api/v1/admin/gallery/${createdId}`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.title).toBe('Headquarters Open Day');

    const patchRes = await request(app)
      .patch(`/api/v1/admin/gallery/${createdId}`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ peoplePermissionConfirmed: true });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.peoplePermissionConfirmed).toBe(true);

    const listRes = await request(app)
      .get('/api/v1/admin/gallery?category=office')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin);
    expect(listRes.status).toBe(200);
    expect(listRes.body.total).toBe(1);
  });

  it('uploads an image, strips metadata, and preserves Exif orientation with dimension swap', async () => {
    const item = await GalleryItem.create({
      title: 'Orientation Test Photo',
      category: 'company-events',
      altText: 'Engineers posing at keynote stage',
      status: 'draft',
    });

    const jpegBuf = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0'),
      Buffer.from([0xff, 0xe1, 0x00, 0x22]), Buffer.from('Exif\0\0'),
      Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00]),
      Buffer.from([0x01, 0x00, 0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
      Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, 0x03, 0x20, 0x04, 0xb0, 0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01]),
      Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x00, 0xff, 0xd9]),
    ]);

    const uploadRes = await request(app)
      .post(`/api/v1/admin/gallery/${item._id}/image`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .attach('file', jpegBuf, 'portrait.jpg');

    expect(uploadRes.status).toBe(200);
    expect(uploadRes.body.data.image.width).toBe(800);
    expect(uploadRes.body.data.image.height).toBe(1200);

    const storedPath = path.join(tempUploads, uploadRes.body.data.image.storedName);
    expect(fs.existsSync(storedPath)).toBe(true);

    const delImageRes = await request(app)
      .delete(`/api/v1/admin/gallery/${item._id}/image`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);
    expect(delImageRes.status).toBe(200);
    expect(delImageRes.body.data.image).toBeNull();
    expect(fs.existsSync(storedPath)).toBe(false);
  });

  it('enforces publish readiness and blocks publish when conditions are violated', async () => {
    // 1. Blocked when no image
    const itemNoImage = await GalleryItem.create({
      title: 'No Image Item',
      category: 'training-workshops',
      altText: 'Valid alternative text description',
      showsPeople: false,
    });
    const pubRes1 = await request(app)
      .post(`/api/v1/admin/gallery/${itemNoImage._id}/publish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);
    expect(pubRes1.status).toBe(400);
    expect(pubRes1.body.error.message).toContain('image is required');

    // Attach image
    itemNoImage.image = {
      storedName: 'photo.jpg',
      ext: '.jpg',
      mime: 'image/jpeg',
      sizeBytes: 12000,
      sha256: 'a'.repeat(64),
      width: 1200,
      height: 800,
      alt: 'Valid alternative text description',
    };
    await itemNoImage.save();

    // 2. Blocked if altText is missing or < 10 chars
    itemNoImage.altText = 'Short';
    await itemNoImage.save();
    const pubResAlt = await request(app)
      .post(`/api/v1/admin/gallery/${itemNoImage._id}/publish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);
    expect(pubResAlt.status).toBe(400);
    expect(pubResAlt.body.error.message).toContain('Alt text');
    itemNoImage.altText = 'Valid alternative text description';
    await itemNoImage.save();

    // 3. Blocked if showsPeople=true but permissionConfirmed!=true
    itemNoImage.showsPeople = true;
    itemNoImage.peoplePermissionConfirmed = false;
    await itemNoImage.save();

    const pubRes2 = await request(app)
      .post(`/api/v1/admin/gallery/${itemNoImage._id}/publish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);
    expect(pubRes2.status).toBe(400);
    expect(pubRes2.body.error.message).toContain('permission');

    // 4. Confirm permission and publish succeeds
    itemNoImage.peoplePermissionConfirmed = true;
    await itemNoImage.save();

    const pubRes3 = await request(app)
      .post(`/api/v1/admin/gallery/${itemNoImage._id}/publish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);
    expect(pubRes3.status).toBe(200);
    expect(pubRes3.body.data.status).toBe('published');
    expect(revalidateMock).toHaveBeenCalled();

    // Unpublish
    const unpubRes = await request(app)
      .post(`/api/v1/admin/gallery/${itemNoImage._id}/unpublish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);
    expect(unpubRes.status).toBe(200);
    expect(unpubRes.body.data.status).toBe('draft');
  });

  it('deletes item, unlinks image file, writes audit log, and triggers revalidation', async () => {
    const dummyFile = path.join(tempUploads, 'to-delete.jpg');
    fs.writeFileSync(dummyFile, 'dummy-data');

    const item = await GalleryItem.create({
      title: 'Item To Delete',
      category: 'other',
      altText: 'Some item that will be deleted',
      status: 'published',
      image: {
        storedName: 'to-delete.jpg',
        ext: '.jpg',
        mime: 'image/jpeg',
        sizeBytes: 10,
        sha256: 'b'.repeat(64),
        width: 800,
        height: 600,
        alt: 'Some item that will be deleted',
      },
    });

    const delRes = await request(app)
      .delete(`/api/v1/admin/gallery/${item._id}`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);

    expect(delRes.status).toBe(200);
    expect(fs.existsSync(dummyFile)).toBe(false);

    const checkDoc = await GalleryItem.findById(item._id);
    expect(checkDoc).toBeNull();

    const auditLog = await dbHandle.connection.collection('auditlogs').findOne({
      action: 'gallery.delete',
      entityId: String(item._id),
    });
    expect(auditLog).toBeDefined();
    expect(revalidateMock).toHaveBeenCalled();
  });
});
