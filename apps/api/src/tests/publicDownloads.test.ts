import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { Download } from '../models/Download.js';

describe('Public Downloads API Routes (M12-3.3)', () => {
  let dbHandle: TestDatabaseHandle;
  const tempUploads = path.join(os.tmpdir(), `public-uploads-${Date.now()}`);
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1, UPLOADS_DIR: tempUploads };
  let app: Express;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await Download.createIndexes();
    if (!fs.existsSync(tempUploads)) {
      fs.mkdirSync(tempUploads, { recursive: true });
    }
  });

  afterAll(async () => {
    try {
      if (fs.existsSync(tempUploads)) {
        fs.rmSync(tempUploads, { recursive: true, force: true });
      }
    } catch {
      // ignore
    }
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    app = createApp({ env: testEnv });
    await Download.deleteMany({});
  });

  it('GET /api/v1/public/downloads returns only published entries with files, omitting internal hashes and names', async () => {
    // 1. Published with file
    const storedPdf = `${crypto.randomUUID()}.pdf`;
    fs.writeFileSync(path.join(tempUploads, storedPdf), '%PDF-1.7\nSample content');
    await Download.create({
      slug: 'published-item',
      title: 'Published Item',
      description: 'A published security guide.',
      category: 'guide',
      status: 'published',
      file: {
        storedName: storedPdf,
        originalName: 'guide.pdf',
        ext: '.pdf',
        mime: 'application/pdf',
        sizeBytes: 25,
        sha256: crypto.createHash('sha256').update('%PDF-1.7\nSample content').digest('hex'),
      },
    });

    // 2. Draft with file
    await Download.create({
      slug: 'draft-item',
      title: 'Draft Item',
      description: 'Draft item desc.',
      category: 'checklist',
      status: 'draft',
      file: {
        storedName: `${crypto.randomUUID()}.txt`,
        originalName: 'draft.txt',
        ext: '.txt',
        mime: 'text/plain',
        sizeBytes: 10,
        sha256: 'abc',
      },
    });

    // 3. Published without file
    await Download.create({
      slug: 'no-file-item',
      title: 'No File Item',
      description: 'Desc',
      category: 'tool',
      status: 'published',
      file: null,
    });

    const res = await request(app).get('/api/v1/public/downloads');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);

    const item = res.body.data[0];
    expect(item.slug).toBe('published-item');
    expect(item.title).toBe('Published Item');
    expect(item.fileType).toBe('PDF');
    expect(item.formattedSize).toBe('25 B');

    // Security check: no internal storedName, sha256 or download counts in response
    expect(item.storedName).toBeUndefined();
    expect(item.sha256).toBeUndefined();
    expect(item.downloads).toBeUndefined();
    expect(item.count).toBeUndefined();
  });

  it('GET /api/v1/public/downloads/:slug/file streams published file with safe headers and correct bytes', async () => {
    const rawBytes = Buffer.from('%PDF-1.5\nVerified bytes payload 123456');
    const expectedSha256 = crypto.createHash('sha256').update(rawBytes).digest('hex');
    const storedPdf = `${crypto.randomUUID()}.pdf`;
    fs.writeFileSync(path.join(tempUploads, storedPdf), rawBytes);

    await Download.create({
      slug: 'incident-template',
      title: 'Incident Template',
      description: 'Incident template description.',
      category: 'template',
      status: 'published',
      file: {
        storedName: storedPdf,
        originalName: 'Incident-Report-Template.pdf',
        ext: '.pdf',
        mime: 'application/pdf',
        sizeBytes: rawBytes.length,
        sha256: expectedSha256,
      },
    });

    // Request file
    const res = await request(app)
      .get('/api/v1/public/downloads/incident-template/file')
      .responseType('blob');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toBe('attachment; filename="Incident-Report-Template.pdf"');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toContain('public');

    // Compare bytes and SHA-256
    const receivedBuffer = Buffer.from(res.body);
    const receivedSha256 = crypto.createHash('sha256').update(receivedBuffer).digest('hex');
    expect(receivedSha256).toBe(expectedSha256);
  });

  it('returns 404 for draft files or unknown slugs', async () => {
    await Download.create({
      slug: 'secret-draft',
      title: 'Secret Draft',
      description: 'Unpublished draft.',
      category: 'guide',
      status: 'draft',
      file: {
        storedName: 'secret.pdf',
        originalName: 'secret.pdf',
        ext: '.pdf',
        mime: 'application/pdf',
        sizeBytes: 10,
        sha256: 'abc',
      },
    });

    // Draft slug returns 404
    const draftRes = await request(app).get('/api/v1/public/downloads/secret-draft/file');
    expect(draftRes.status).toBe(404);

    // Unknown slug returns 404
    const unknownRes = await request(app).get('/api/v1/public/downloads/unknown-slug/file');
    expect(unknownRes.status).toBe(404);
  });
});
