import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { NewsItem } from '../models/NewsItem.js';

describe('Public Newsroom Endpoints (M12-5)', () => {
  let dbHandle: TestDatabaseHandle;
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1 };
  let app: Express;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await NewsItem.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    app = createApp({ env: testEnv });
    await NewsItem.deleteMany({});
  });

  it('strictly validates query parameters and rejects invalid values with 400', async () => {
    // Bad page 0
    const resBadPage = await request(app).get('/api/v1/public/newsroom?page=0');
    expect(resBadPage.status).toBe(400);
    expect(resBadPage.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // Bad page 1001
    const resHugePage = await request(app).get('/api/v1/public/newsroom?page=1001');
    expect(resHugePage.status).toBe(400);
    expect(resHugePage.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // Bad category
    const resBadCat = await request(app).get('/api/v1/public/newsroom?category=fake-cat');
    expect(resBadCat.status).toBe(400);
    expect(resBadCat.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
  });

  it('returns only published items, sorted by itemDate descending', async () => {
    const olderDate = new Date('2026-10-01T10:00:00Z');
    const newerDate = new Date('2026-10-15T10:00:00Z');

    // Published item 1 (older)
    await NewsItem.create({
      slug: 'older-news-item-123456',
      title: 'Older News',
      summary: 'Older summary',
      category: 'industry',
      sourceName: 'Industry Daily',
      sourceUrl: 'https://news.example.com/older',
      itemDate: olderDate,
      status: 'published',
      publishedAt: olderDate,
    });

    // Published item 2 (newer)
    await NewsItem.create({
      slug: 'newer-news-item-789012',
      title: 'Newer News',
      summary: 'Newer summary',
      category: 'vulnerability',
      sourceName: 'Vuln DB',
      sourceUrl: 'https://news.example.com/newer',
      itemDate: newerDate,
      status: 'published',
      publishedAt: newerDate,
    });

    // Draft item (should never appear)
    await NewsItem.create({
      slug: 'draft-news-item-345678',
      title: 'Draft News',
      summary: 'Draft summary',
      category: 'threat-intel',
      sourceName: 'Internal',
      sourceUrl: 'https://news.example.com/draft',
      itemDate: new Date(),
      status: 'draft',
      publishedAt: null,
    });

    const res = await request(app).get('/api/v1/public/newsroom');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=60, stale-while-revalidate=300');
    expect(res.body.total).toBe(2);
    expect(res.body.data.length).toBe(2);
    expect(res.body.data[0].slug).toBe('newer-news-item-789012');
    expect(res.body.data[1].slug).toBe('older-news-item-123456');
    expect(res.body.availableCategories).toContain('industry');
    expect(res.body.availableCategories).toContain('vulnerability');
    expect(res.body.availableCategories).not.toContain('threat-intel'); // only draft exists
  });

  it('filters by category accurately', async () => {
    await NewsItem.create({
      slug: 'vuln-news-123456',
      title: 'Vuln News',
      summary: 'Summary',
      category: 'vulnerability',
      sourceName: 'Vuln Source',
      sourceUrl: 'https://news.example.com/vuln',
      itemDate: new Date(),
      status: 'published',
      publishedAt: new Date(),
    });

    await NewsItem.create({
      slug: 'industry-news-789012',
      title: 'Industry News',
      summary: 'Summary',
      category: 'industry',
      sourceName: 'Industry Source',
      sourceUrl: 'https://news.example.com/industry',
      itemDate: new Date(),
      status: 'published',
      publishedAt: new Date(),
    });

    const res = await request(app).get('/api/v1/public/newsroom?category=vulnerability');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].slug).toBe('vuln-news-123456');
  });

  it('rejects non-GET requests as public routes are GET-only', async () => {
    const postRes = await request(app).post('/api/v1/public/newsroom').send({});
    expect(postRes.status).toBe(404);

    const putRes = await request(app).put('/api/v1/public/newsroom').send({});
    expect(putRes.status).toBe(404);

    const deleteRes = await request(app).delete('/api/v1/public/newsroom');
    expect(deleteRes.status).toBe(404);
  });
});
