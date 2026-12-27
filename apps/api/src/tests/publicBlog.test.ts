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
import { Post } from '../models/Post.js';

describe('Public Blog Endpoints (M12-4)', () => {
  let dbHandle: TestDatabaseHandle;
  const tempUploads = path.join(os.tmpdir(), `test-pub-blog-${Date.now()}`);
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1, UPLOADS_DIR: tempUploads };
  let app: Express;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await Post.createIndexes();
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
    app = createApp({ env: testEnv });
    await Post.deleteMany({});
  });

  it('strictly validates query parameters and rejects invalid values with 400', async () => {
    // Negative or zero page
    const resBadPage = await request(app).get('/api/v1/public/blog?page=0');
    expect(resBadPage.status).toBe(400);
    expect(resBadPage.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // Page > 1000
    const resHugePage = await request(app).get('/api/v1/public/blog?page=1001');
    expect(resHugePage.status).toBe(400);
    expect(resHugePage.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // Invalid category
    const resBadCat = await request(app).get('/api/v1/public/blog?category=nonexistent-cat');
    expect(resBadCat.status).toBe(400);
    expect(resBadCat.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // Invalid tag (> 30 chars or non-kebab)
    const resBadTag = await request(app).get('/api/v1/public/blog?tag=' + 'a'.repeat(35));
    expect(resBadTag.status).toBe(400);
    expect(resBadTag.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
  });

  it('lists only published posts, sorts newest first, and excludes drafts', async () => {
    await Post.create({
      title: 'Draft Post',
      slug: 'draft-post',
      excerpt: 'Draft excerpt.',
      body: 'Draft body.',
      category: 'security-insights',
      authorName: 'Author',
      status: 'draft',
    });

    await Post.create({
      title: 'First Published',
      slug: 'first-published',
      excerpt: 'First excerpt.',
      body: 'First body.',
      category: 'security-insights',
      tags: ['network'],
      authorName: 'Author',
      status: 'published',
      publishedAt: new Date(Date.now() - 100000),
    });

    await Post.create({
      title: 'Second Published',
      slug: 'second-published',
      excerpt: 'Second excerpt.',
      body: 'Second body.',
      category: 'ai',
      tags: ['ml', 'defense'],
      authorName: 'Author',
      status: 'published',
      publishedAt: new Date(Date.now()),
    });

    const res = await request(app).get('/api/v1/public/blog');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.data).toHaveLength(2);
    // Newest first
    expect(res.body.data[0].slug).toBe('second-published');
    expect(res.body.data[1].slug).toBe('first-published');
    // Ensure body is NOT exposed on list endpoint cards
    expect(res.body.data[0].body).toBeUndefined();

    // Filter by category
    const catRes = await request(app).get('/api/v1/public/blog?category=ai');
    expect(catRes.status).toBe(200);
    expect(catRes.body.total).toBe(1);
    expect(catRes.body.data[0].slug).toBe('second-published');

    // Filter by tag
    const tagRes = await request(app).get('/api/v1/public/blog?tag=network');
    expect(tagRes.status).toBe(200);
    expect(tagRes.body.total).toBe(1);
    expect(tagRes.body.data[0].slug).toBe('first-published');
  });

  it('returns published post detail by slug and returns 404 for draft post', async () => {
    await Post.create({
      title: 'Secret Draft',
      slug: 'secret-draft',
      excerpt: 'Secret draft.',
      body: 'Secret body.',
      category: 'company-news',
      authorName: 'Author',
      status: 'draft',
    });

    const draftRes = await request(app).get('/api/v1/public/blog/secret-draft');
    expect(draftRes.status).toBe(404);
    expect(draftRes.body.error.code).toBe(ErrorCodes.NOT_FOUND);

    await Post.create({
      title: 'Published Post with Headings',
      slug: 'published-post-with-headings',
      excerpt: 'Public post excerpt.',
      body: '# Heading 1\nContent.\n## Heading 2\nMore content.\n### Heading 3\nEven more.',
      category: 'guides',
      authorName: 'Lead Researcher',
      status: 'published',
      publishedAt: new Date(),
    });

    const pubRes = await request(app).get('/api/v1/public/blog/published-post-with-headings');
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.title).toBe('Published Post with Headings');
    expect(pubRes.body.data.body).toContain('Heading 1');
    expect(pubRes.body.data.readingMinutes).toBeGreaterThanOrEqual(1);
    expect(pubRes.body.data.toc).toBeDefined();
  });

  it('serves cover image stream for published posts and returns 404 for draft or missing cover', async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
    const storedName = `${crypto.randomUUID()}.png`;
    fs.mkdirSync(tempUploads, { recursive: true });
    fs.writeFileSync(path.join(tempUploads, storedName), pngBytes);

    await Post.create({
      title: 'Post With Cover',
      slug: 'post-with-cover',
      excerpt: 'Post with cover.',
      body: 'Post body.',
      category: 'security-insights',
      authorName: 'Author',
      status: 'published',
      publishedAt: new Date(),
      coverImage: {
        storedName,
        ext: '.png',
        mime: 'image/png',
        sizeBytes: pngBytes.length,
        sha256: 'xyz789',
        alt: 'Cover illustration',
      },
    });

    const res = await request(app).get('/api/v1/public/blog/post-with-cover/cover');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(Number(res.headers['content-length'])).toBe(pngBytes.length);
    expect(res.body).toEqual(pngBytes);

    // Non-existent post cover
    const notFoundRes = await request(app).get('/api/v1/public/blog/nonexistent/cover');
    expect(notFoundRes.status).toBe(404);
  });

  it('rejects invalid and path traversal slugs with 404 on post detail and cover routes', async () => {
    const invalidSlugs = ['../secret', 'evil/path', 'invalid_slug!', 'has%20spaces', '..%2f..%2fetc%2fpasswd'];
    for (const slug of invalidSlugs) {
      const detailRes = await request(app).get(`/api/v1/public/blog/${encodeURIComponent(slug)}`);
      expect(detailRes.status).toBe(404);
      expect(detailRes.body.error.code).toBe(ErrorCodes.NOT_FOUND);

      const coverRes = await request(app).get(`/api/v1/public/blog/${encodeURIComponent(slug)}/cover`);
      expect(coverRes.status).toBe(404);
      expect(coverRes.body.error.code).toBe(ErrorCodes.NOT_FOUND);
    }
  });

  it('rejects mutating non-GET requests on public blog endpoints with 404', async () => {
    const postRes = await request(app).post('/api/v1/public/blog').send({});
    expect(postRes.status).toBe(404);

    const putRes = await request(app).put('/api/v1/public/blog/test-slug').send({});
    expect(putRes.status).toBe(404);

    const delRes = await request(app).delete('/api/v1/public/blog/test-slug').send({});
    expect(delRes.status).toBe(404);
  });
});

