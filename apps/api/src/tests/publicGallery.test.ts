import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { GalleryItem } from '../models/GalleryItem.js';

describe('Public Gallery Routes (M12-9)', () => {
  let dbHandle: TestDatabaseHandle;
  const tempUploads = path.join(os.tmpdir(), `gallery-public-test-${Date.now()}`);
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1, UPLOADS_DIR: tempUploads };
  let app: Express;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    if (!fs.existsSync(tempUploads)) fs.mkdirSync(tempUploads, { recursive: true });
    await GalleryItem.createIndexes();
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
    app = createApp({ env: testEnv });
    await GalleryItem.deleteMany({});
  });

  it('lists only published items and strictly omits internal permission fields', async () => {
    // 1. Published item with sensitive permission note
    const pubItem = await GalleryItem.create({
      title: 'Company Summit 2026',
      caption: 'Main auditorium opening keynote',
      altText: 'Auditorium filled with attendees watching keynote',
      category: 'company-events',
      sortOrder: 1,
      status: 'published',
      publishedAt: new Date(),
      showsPeople: true,
      peoplePermissionConfirmed: true,
      peoplePermissionNote: 'TOP SECRET HR CONSENT NOTE #4829',
      image: {
        storedName: 'summit.jpg',
        ext: '.jpg',
        mime: 'image/jpeg',
        sizeBytes: 4096,
        sha256: 'c'.repeat(64),
        width: 1600,
        height: 900,
        alt: 'Auditorium filled with attendees watching keynote',
      },
    });

    // 2. Draft item
    await GalleryItem.create({
      title: 'Unpublished Draft Photo',
      category: 'team',
      status: 'draft',
      showsPeople: false,
      peoplePermissionConfirmed: false,
    });

    const res = await request(app).get('/api/v1/public/gallery');
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.data.length).toBe(1);

    const first = res.body.data[0];
    expect(first.id).toBe(String(pubItem._id));
    expect(first.title).toBe('Company Summit 2026');
    expect(first.imageUrl).toBe(`/api/v1/public/gallery/${pubItem._id}/image`);
    expect(first.aspectRatio).toBeCloseTo(1600 / 900);

    // SECURITY: assert permissionNote, showsPeople, peoplePermissionConfirmed are NEVER present
    expect(first.peoplePermissionNote).toBeUndefined();
    expect(first.showsPeople).toBeUndefined();
    expect(first.peoplePermissionConfirmed).toBeUndefined();

    // Verify raw JSON response string does NOT contain the secret note or internal fields
    const rawText = JSON.stringify(res.body);
    expect(rawText).not.toContain('peoplePermissionNote');
    expect(rawText).not.toContain('TOP SECRET HR CONSENT NOTE #4829');
    expect(rawText).not.toContain('Unpublished Draft Photo');
  });

  it('filters by category and paginates cleanly', async () => {
    for (let i = 1; i <= 3; i++) {
      await GalleryItem.create({
        title: `Team Photo ${i}`,
        category: 'team',
        altText: `Engineering team members in discussion room ${i}`,
        status: 'published',
        sortOrder: i,
        image: {
          storedName: `team-${i}.jpg`,
          ext: '.jpg',
          mime: 'image/jpeg',
          sizeBytes: 1000,
          sha256: `${i}`.repeat(64),
          width: 800,
          height: 600,
          alt: `Engineering team members in discussion room ${i}`,
        },
      });
    }

    await GalleryItem.create({
      title: 'Office Cafeteria',
      category: 'office',
      altText: 'Office cafeteria dining space with tables',
      status: 'published',
      sortOrder: 1,
      image: {
        storedName: 'office-1.jpg',
        ext: '.jpg',
        mime: 'image/jpeg',
        sizeBytes: 1000,
        sha256: 'f'.repeat(64),
        width: 800,
        height: 600,
        alt: 'Office cafeteria dining space with tables',
      },
    });

    const resTeam = await request(app).get('/api/v1/public/gallery?category=team');
    expect(resTeam.status).toBe(200);
    expect(resTeam.body.pagination.total).toBe(3);
    expect(resTeam.body.data.length).toBe(3);
    expect(resTeam.body.categories).toContain('team');
    expect(resTeam.body.categories).toContain('office');
  });

  it('validates query params returning 400 (never 500)', async () => {
    const resBadPage = await request(app).get('/api/v1/public/gallery?page=0');
    expect(resBadPage.status).toBe(400);
    expect(resBadPage.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    const resBadCat = await request(app).get('/api/v1/public/gallery?category=invalid-cat');
    expect(resBadCat.status).toBe(400);
    expect(resBadCat.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
  });

  it('serves published images with safe headers and returns 404 for draft or missing images', async () => {
    const dummyImage = path.join(tempUploads, 'real-gallery.jpg');
    const imagePayload = Buffer.from('FAKE-JPEG-DATA-HEADER');
    fs.writeFileSync(dummyImage, imagePayload);

    const publishedItem = await GalleryItem.create({
      title: 'Safe Header Photo',
      category: 'office',
      altText: 'Testing public image serving headers',
      status: 'published',
      image: {
        storedName: 'real-gallery.jpg',
        ext: '.jpg',
        mime: 'image/jpeg',
        sizeBytes: imagePayload.length,
        sha256: 'e'.repeat(64),
        width: 1200,
        height: 800,
        alt: 'Testing public image serving headers',
      },
    });

    const draftItem = await GalleryItem.create({
      title: 'Draft Photo',
      category: 'office',
      altText: 'Testing draft image not accessible',
      status: 'draft',
      image: {
        storedName: 'real-gallery.jpg',
        ext: '.jpg',
        mime: 'image/jpeg',
        sizeBytes: imagePayload.length,
        sha256: 'e'.repeat(64),
        width: 1200,
        height: 800,
        alt: 'Testing draft image not accessible',
      },
    });

    // 1. Success on published
    const res = await request(app).get(`/api/v1/public/gallery/${publishedItem._id}/image`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('image/jpeg');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toContain('public, max-age=86400');
    expect(res.body).toEqual(imagePayload);

    // 2. 404 on draft
    const resDraft = await request(app).get(`/api/v1/public/gallery/${draftItem._id}/image`);
    expect(resDraft.status).toBe(404);

    // 3. 404 on nonexistent id
    const resMissing = await request(app).get('/api/v1/public/gallery/507f1f77bcf86cd799439011/image');
    expect(resMissing.status).toBe(404);
  });
});

