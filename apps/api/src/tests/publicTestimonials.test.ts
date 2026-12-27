import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { Testimonial } from '../models/Testimonial.js';

describe('Public Testimonials Endpoints (M12-6)', () => {
  let dbHandle: TestDatabaseHandle;
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1 };
  let app: Express;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await Testimonial.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    app = createApp({ env: testEnv });
    await Testimonial.deleteMany({});
  });

  it('strictly validates query parameters and rejects invalid service slugs with 400', async () => {
    // Bad uppercase service slug
    const resUpper = await request(app).get('/api/v1/public/testimonials?service=Cloud-Security');
    expect(resUpper.status).toBe(400);
    expect(resUpper.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // Overlong slug (> 80 chars)
    const resLong = await request(app).get(`/api/v1/public/testimonials?service=${'a'.repeat(81)}`);
    expect(resLong.status).toBe(400);
    expect(resLong.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // Valid query format returns 200
    const resValid = await request(app).get('/api/v1/public/testimonials?service=cloud-security');
    expect(resValid.status).toBe(200);
    expect(resValid.body.data).toEqual([]);
  });

  it('returns only published items, sorted by sortOrder asc then publishedAt desc', async () => {
    const olderDate = new Date('2026-10-01T10:00:00Z');
    const newerDate = new Date('2026-10-15T10:00:00Z');

    // Draft item (must NEVER be returned)
    await Testimonial.create({
      quote: 'Draft quote that should never be visible to visitors.',
      authorName: 'Draft Author',
      authorRole: 'Tester',
      status: 'draft',
      permissionConfirmed: true,
      permissionNote: 'Note',
      sortOrder: 0,
    });

    // Published item 1 (sortOrder 1)
    await Testimonial.create({
      quote: 'Second published testimonial with higher sort order.',
      authorName: 'Alex Rivera',
      authorRole: 'VP of Engineering',
      organization: 'FinTech Cloud',
      status: 'published',
      publishedAt: newerDate,
      permissionConfirmed: true,
      permissionNote: 'Written email consent',
      sortOrder: 1,
    });

    // Published item 2 (sortOrder 0)
    await Testimonial.create({
      quote: 'First published testimonial with lower sort order.',
      authorName: 'Sam Taylor',
      authorRole: 'CISO',
      organization: 'CyberBank',
      status: 'published',
      publishedAt: olderDate,
      permissionConfirmed: true,
      permissionNote: 'Verified signed release',
      sortOrder: 0,
    });

    const res = await request(app).get('/api/v1/public/testimonials');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.data).toHaveLength(2);

    // First item is sortOrder 0
    expect(res.body.data[0].displayName).toBe('Sam Taylor');
    expect(res.body.data[0].authorRole).toBe('CISO');
    expect(res.body.data[0].organization).toBe('CyberBank');

    // Second item is sortOrder 1
    expect(res.body.data[1].displayName).toBe('Alex Rivera');
  });

  it('enforces anonymous privacy: authorName is never sent when anonymous is true', async () => {
    await Testimonial.create({
      quote: 'Antigravity found critical cloud misconfigurations before our production launch.',
      authorName: 'Real Secret Name',
      authorRole: 'Head of Infrastructure',
      organization: 'Confidential Defense Tech',
      anonymous: true,
      status: 'published',
      publishedAt: new Date(),
      permissionConfirmed: true,
      permissionNote: 'Consent granted via NDA memo with requirement for anonymity',
      sortOrder: 0,
    });

    const res = await request(app).get('/api/v1/public/testimonials');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);

    const item = res.body.data[0];
    expect(item.displayName).toBeNull();
    expect(item.authorRole).toBe('Head of Infrastructure');
    expect(item.organization).toBe('Confidential Defense Tech');

    // Ensure raw response JSON does NOT contain authorName, permissionNote, or permissionConfirmed
    const jsonStr = JSON.stringify(res.body);
    expect(jsonStr).not.toContain('Real Secret Name');
    expect(jsonStr).not.toContain('permissionNote');
    expect(jsonStr).not.toContain('permissionConfirmed');
    expect(jsonStr).not.toContain('NDA memo');
    expect(jsonStr).not.toContain('_id');
  });

  it('filters by relatedServiceSlug query param', async () => {
    await Testimonial.create({
      quote: 'Exceptional cloud penetration testing delivered on time.',
      authorName: 'Chris Evans',
      authorRole: 'Director of Security',
      relatedServiceSlug: 'cloud-penetration-testing',
      status: 'published',
      publishedAt: new Date(),
      permissionConfirmed: true,
      permissionNote: 'Approved via email',
    });

    await Testimonial.create({
      quote: 'Outstanding AI model red teaming assessment.',
      authorName: 'Morgan Riley',
      authorRole: 'AI Lead',
      relatedServiceSlug: 'ai-red-teaming',
      status: 'published',
      publishedAt: new Date(),
      permissionConfirmed: true,
      permissionNote: 'Approved via email',
    });

    const resFiltered = await request(app).get('/api/v1/public/testimonials?service=cloud-penetration-testing');
    expect(resFiltered.status).toBe(200);
    expect(resFiltered.body.total).toBe(1);
    expect(resFiltered.body.data[0].displayName).toBe('Chris Evans');

    const resEmpty = await request(app).get('/api/v1/public/testimonials?service=non-existent-service');
    expect(resEmpty.status).toBe(200);
    expect(resEmpty.body.total).toBe(0);
  });

  it('enforces that public routes are GET only and reject mutating methods', async () => {
    const postRes = await request(app).post('/api/v1/public/testimonials').send({});
    expect(postRes.status).toBe(404);

    const putRes = await request(app).put('/api/v1/public/testimonials').send({});
    expect(putRes.status).toBe(404);

    const deleteRes = await request(app).delete('/api/v1/public/testimonials');
    expect(deleteRes.status).toBe(404);
  });
});

