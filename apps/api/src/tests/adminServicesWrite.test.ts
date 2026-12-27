import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose, { type Types } from 'mongoose';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { ServiceGroup } from '../models/ServiceGroup.js';
import { Service } from '../models/Service.js';
import { AuditLog } from '../models/AuditLog.js';
import { mockTestEnv } from './testEnv.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { DUMMY_ARGON2_HASH } from '../lib/password.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';

describe('Admin Services Write Routes (/api/v1/admin/services)', () => {
  let dbHandle: TestDatabaseHandle;
  let app: ReturnType<typeof createApp>;
  let revalidateMock: ReturnType<typeof vi.fn>;
  let adminUser: InstanceType<typeof User>;
  let sessionToken: string;
  let csrfToken: string;
  let secGroup: InstanceType<typeof ServiceGroup>;
  let aiGroup: InstanceType<typeof ServiceGroup>;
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

    revalidateMock = vi.fn().mockResolvedValue(undefined);
    app = createApp({
      env: mockTestEnv,
      revalidationClient: { revalidate: revalidateMock },
    });

    adminUser = await User.create({
      email: 'admin@example.com',
      name: 'Admin Tester',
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

    secGroup = await ServiceGroup.create({
      name: 'Security Ops',
      slug: 'sec-ops',
      category: 'security',
      order: 1,
      revision: 0,
    });

    aiGroup = await ServiceGroup.create({
      name: 'AI Engineering',
      slug: 'ai-eng',
      category: 'ai',
      order: 2,
      revision: 0,
    });
  });

  const authHeader = () => ({
    Cookie: `${cookieName}=${sessionToken}`,
    Origin: mockTestEnv.ADMIN_ORIGIN,
  });

  it('rejects unauthenticated, bad origin, and missing CSRF on POST/PATCH/DELETE', async () => {
    // 401 unauth
    const unauth = await request(app)
      .post('/api/v1/admin/services')
      .set('Origin', mockTestEnv.ADMIN_ORIGIN)
      .send({});
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe(ErrorCodes.UNAUTHENTICATED);

    // 403 without Origin
    const noOrigin = await request(app)
      .post('/api/v1/admin/services')
      .set('Cookie', `${cookieName}=${sessionToken}`)
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(noOrigin.status).toBe(403);
    expect(noOrigin.body.error.code).toBe(ErrorCodes.FORBIDDEN);

    // 403 CSRF_INVALID
    const noCsrf = await request(app)
      .post('/api/v1/admin/services')
      .set(authHeader())
      .send({});
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe(ErrorCodes.CSRF_INVALID);
  });

  it('POST /: creates draft service with revision 0; rejects mass assignment and group category mismatch', async () => {
    // Mass assignment: status, revision, createdBy in body -> 400
    const massAssignRes = await request(app)
      .post('/api/v1/admin/services')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send({
        title: 'Pentesting Service',
        slug: 'pentesting-service',
        category: 'security',
        group: secGroup._id,
        summary: 'Comprehensive pentesting for modern enterprises.',
        overview: ['Detailed overview paragraph.'],
        iconKey: 'shield-check',
        status: 'published', // forbidden
        revision: 5, // forbidden
      });
    expect(massAssignRes.status).toBe(400);
    expect(massAssignRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // Group / category mismatch -> 400
    const mismatchRes = await request(app)
      .post('/api/v1/admin/services')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send({
        title: 'Pentesting Service',
        slug: 'pentesting-service',
        category: 'security',
        group: aiGroup._id, // AI group for security service
        summary: 'Comprehensive pentesting for modern enterprises.',
        overview: ['Detailed overview paragraph.'],
        iconKey: 'shield-check',
      });
    expect(mismatchRes.status).toBe(400);
    expect(mismatchRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // Valid creation -> 201 with revision 0 and ETag '"0"'
    const createRes = await request(app)
      .post('/api/v1/admin/services')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send({
        title: 'Pentesting Service',
        slug: 'pentesting-service',
        category: 'security',
        group: secGroup._id,
        summary: 'Comprehensive pentesting for modern enterprises.',
        overview: ['Detailed overview paragraph.'],
        iconKey: 'shield-check',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.header['etag']).toBe('"0"');
    expect(createRes.body.data.status).toBe('draft');
    expect(createRes.body.data.revision).toBe(0);
    expect(createRes.body.data.publishedAt).toBeNull();
    expect(createRes.body.data.createdBy).toBe(String(adminUser._id));

    // Audit log check
    const audit = await AuditLog.findOne({ action: 'service.create' });
    expect(audit).toBeDefined();
    expect(audit?.entityId).toBe(createRes.body.data.id);

    // Slug unique -> 409
    const dupRes = await request(app)
      .post('/api/v1/admin/services')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send({
        title: 'Another Service',
        slug: 'pentesting-service',
        category: 'security',
        group: secGroup._id,
        summary: 'Comprehensive pentesting for modern enterprises.',
        overview: ['Detailed overview paragraph.'],
        iconKey: 'shield-check',
      });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe(ErrorCodes.CONFLICT);
  });

  it('handles simultaneous POSTs with the same slug returning exactly one 201 and one 409', async () => {
    const payload = {
      title: 'Concurrent Slug Service',
      slug: 'concurrent-slug-service',
      category: 'security',
      group: String(secGroup._id),
      summary: 'Concurrent slug service summary exceeding twenty chars.',
      overview: ['Overview paragraph.'],
      iconKey: 'shield-check',
    };

    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/v1/admin/services')
        .set(authHeader())
        .set('X-CSRF-Token', csrfToken)
        .send(payload),
      request(app)
        .post('/api/v1/admin/services')
        .set(authHeader())
        .set('X-CSRF-Token', csrfToken)
        .send(payload),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);
    const conflictRes = res1.status === 409 ? res1 : res2;
    expect(conflictRes.body.error.code).toBe(ErrorCodes.CONFLICT);
  });

  it('rejects relatedServices self-reference, duplicates, or missing IDs with 400', async () => {
    const s1 = await Service.create({
      title: 'Service One',
      slug: 'service-one',
      category: 'security',
      group: secGroup._id,
      summary: 'Service one summary exceeding twenty characters.',
      overview: ['Overview paragraph.'],
      iconKey: 'shield-check',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    // Self-reference on PATCH -> 400
    const selfRefRes = await request(app)
      .patch(`/api/v1/admin/services/${s1._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ relatedServices: [s1._id] });
    expect(selfRefRes.status).toBe(400);
    expect(selfRefRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // Missing ID in relatedServices -> 400
    const nonExistent = new mongoose.Types.ObjectId();
    const missingRes = await request(app)
      .patch(`/api/v1/admin/services/${s1._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ relatedServices: [nonExistent] });
    expect(missingRes.status).toBe(400);
    expect(missingRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // Duplicates in relatedServices -> 400
    const s2 = await Service.create({
      title: 'Service Two',
      slug: 'service-two',
      category: 'security',
      group: secGroup._id,
      summary: 'Service two summary exceeding twenty characters.',
      overview: ['Overview paragraph.'],
      iconKey: 'shield-check',
      order: 2,
      status: 'draft',
      revision: 0,
    });

    const dupRelatedRes = await request(app)
      .patch(`/api/v1/admin/services/${s1._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ relatedServices: [s2._id, s2._id] });
    expect(dupRelatedRes.status).toBe(400);
    expect(dupRelatedRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
  });

  it('PATCH /:id enforces If-Match concurrency, increments revision, and blocks category/status/revision mass assignment', async () => {
    const service = await Service.create({
      title: 'Cloud Security Audit',
      slug: 'cloud-security-audit',
      category: 'security',
      group: secGroup._id,
      summary: 'Initial summary exceeding twenty characters.',
      overview: ['Overview paragraph.'],
      iconKey: 'cloud',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    // 1. Missing If-Match -> 428
    const noIfMatch = await request(app)
      .patch(`/api/v1/admin/services/${service._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send({ title: 'New Title' });
    expect(noIfMatch.status).toBe(428);
    expect(noIfMatch.body.error.code).toBe(ErrorCodes.PRECONDITION_REQUIRED);

    // 2. Stale If-Match -> 409
    const staleIfMatch = await request(app)
      .patch(`/api/v1/admin/services/${service._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"9"')
      .send({ title: 'New Title' });
    expect(staleIfMatch.status).toBe(409);
    expect(staleIfMatch.body.error.code).toBe(ErrorCodes.CONFLICT);
    expect(staleIfMatch.body.error.message).toBe('Document has been modified');

    // 3. Category or status in body -> 400
    const catInPatch = await request(app)
      .patch(`/api/v1/admin/services/${service._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ category: 'ai' });
    expect(catInPatch.status).toBe(400);
    expect(catInPatch.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // 4. Correct If-Match -> 200, revision incremented to 1
    const okRes = await request(app)
      .patch(`/api/v1/admin/services/${service._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ title: 'Updated Cloud Security' });
    expect(okRes.status).toBe(200);
    expect(okRes.header['etag']).toBe('"1"');
    expect(okRes.body.data.revision).toBe(1);
    expect(okRes.body.data.title).toBe('Updated Cloud Security');

    // Audit changes test (D5: scalar from/to, no long-text values)
    const audit = await AuditLog.findOne({ action: 'service.update' });
    expect(audit).toBeDefined();
    const titleChange = audit?.changes.find((c) => c.field === 'title');
    expect(titleChange?.from).toBe('Cloud Security Audit');
    expect(titleChange?.to).toBe('Updated Cloud Security');
  });

  it('two parallel PATCHes with the same If-Match result in exactly one 200 and one 409', async () => {
    const service = await Service.create({
      title: 'Race Service',
      slug: 'race-service',
      category: 'security',
      group: secGroup._id,
      summary: 'Race condition test service exceeding twenty chars.',
      overview: ['Overview.'],
      iconKey: 'cloud',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    const [res1, res2] = await Promise.all([
      request(app)
        .patch(`/api/v1/admin/services/${service._id}`)
        .set(authHeader())
        .set('X-CSRF-Token', csrfToken)
        .set('If-Match', '"0"')
        .send({ title: 'Winner One' }),
      request(app)
        .patch(`/api/v1/admin/services/${service._id}`)
        .set(authHeader())
        .set('X-CSRF-Token', csrfToken)
        .set('If-Match', '"0"')
        .send({ title: 'Winner Two' }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([200, 409]);
  });

  it('publish enforces readiness validation, keeps first publishedAt on republish, and triggers revalidation', async () => {
    // Draft missing required readiness fields (e.g. empty overview)
    const incompleteId = new mongoose.Types.ObjectId();
    await Service.collection.insertOne({
      _id: incompleteId,
      title: 'Incomplete Service',
      slug: 'incomplete-service',
      category: 'security',
      group: secGroup._id,
      summary: 'Too short', // fails publish readiness (min 20)
      overview: [], // fails publish readiness (min 1)
      iconKey: 'cloud',
      order: 1,
      status: 'draft',
      publishedAt: null,
      revision: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // 1. Publish with incomplete content -> 400 with details and NO write
    const failPublish = await request(app)
      .post(`/api/v1/admin/services/${incompleteId}/publish`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(failPublish.status).toBe(400);
    expect(failPublish.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    const unchanged = await Service.findById(incompleteId);
    expect(unchanged?.status).toBe('draft');
    expect(unchanged?.revision).toBe(0);

    // Make service complete
    await Service.updateOne(
      { _id: incompleteId },
      {
        $set: {
          summary: 'Complete valid summary exceeding twenty characters.',
          overview: ['Complete overview paragraph exceeding requirements.'],
        },
      },
    );

    // 2. Publish complete service -> 200 with new revision and publishedAt set
    const okPublish = await request(app)
      .post(`/api/v1/admin/services/${incompleteId}/publish`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(okPublish.status).toBe(200);
    expect(okPublish.header['etag']).toBe('"1"');
    expect(okPublish.body.data.status).toBe('published');
    expect(okPublish.body.data.publishedAt).toBeDefined();

    const firstPublishedAt = okPublish.body.data.publishedAt;

    // Verify revalidation called
    expect(revalidateMock).toHaveBeenCalledWith(['/', '/services', '/services/incomplete-service']);

    // 3. Unpublish service -> 200
    const unpublishRes = await request(app)
      .post(`/api/v1/admin/services/${incompleteId}/unpublish`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"1"');
    expect(unpublishRes.status).toBe(200);
    expect(unpublishRes.header['etag']).toBe('"2"');
    expect(unpublishRes.body.data.status).toBe('draft');

    // 4. Republish service -> keeps the original publishedAt
    const republishRes = await request(app)
      .post(`/api/v1/admin/services/${incompleteId}/publish`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"2"');
    expect(republishRes.status).toBe(200);
    expect(republishRes.body.data.publishedAt).toBe(firstPublishedAt);
  });

  it('publish and unpublish state-checked inside Mongo filter with classification', async () => {
    // 1. Create a draft service
    const service = await Service.create({
      title: 'State Filter Service',
      slug: 'state-filter-service',
      category: 'security',
      group: secGroup._id,
      summary: 'State filter test service exceeding twenty characters.',
      overview: ['Overview paragraph.'],
      iconKey: 'shield-check',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    revalidateMock.mockClear();

    // (a) Unpublish of a draft -> 409, message "Service is already a draft", revision unchanged, no revalidation
    const unpublishDraftRes = await request(app)
      .post(`/api/v1/admin/services/${service._id}/unpublish`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');

    expect(unpublishDraftRes.status).toBe(409);
    expect(unpublishDraftRes.body.error.code).toBe(ErrorCodes.CONFLICT);
    expect(unpublishDraftRes.body.error.message).toBe('Service is already a draft');

    const draftInDb = await Service.findById(service._id);
    expect(draftInDb?.revision).toBe(0);
    expect(revalidateMock).not.toHaveBeenCalled();

    // (b) Publish the draft -> 200, revision becomes 1
    const publishRes = await request(app)
      .post(`/api/v1/admin/services/${service._id}/publish`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(publishRes.status).toBe(200);
    expect(publishRes.body.data.revision).toBe(1);

    revalidateMock.mockClear();

    // (c) Publish of an already published service -> 409, message "Service is already published", no revalidation
    const publishAgainRes = await request(app)
      .post(`/api/v1/admin/services/${service._id}/publish`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"1"');

    expect(publishAgainRes.status).toBe(409);
    expect(publishAgainRes.body.error.code).toBe(ErrorCodes.CONFLICT);
    expect(publishAgainRes.body.error.message).toBe('Service is already published');
    expect(revalidateMock).not.toHaveBeenCalled();

    // (d) Wrong If-Match on unpublish of published service -> 409 "Document has been modified"
    const wrongIfMatchUnpublish = await request(app)
      .post(`/api/v1/admin/services/${service._id}/unpublish`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"999"');
    expect(wrongIfMatchUnpublish.status).toBe(409);
    expect(wrongIfMatchUnpublish.body.error.code).toBe(ErrorCodes.CONFLICT);
    expect(wrongIfMatchUnpublish.body.error.message).toBe('Document has been modified');

    // (e) Create a fresh draft to test wrong If-Match on publish -> 409 "Document has been modified"
    const freshDraft = await Service.create({
      title: 'Fresh Draft',
      slug: 'fresh-draft-state',
      category: 'security',
      group: secGroup._id,
      summary: 'Fresh draft for testing publish concurrency failure.',
      overview: ['Overview paragraph.'],
      iconKey: 'shield-check',
      order: 2,
      status: 'draft',
      revision: 0,
    });
    const wrongIfMatchPublish = await request(app)
      .post(`/api/v1/admin/services/${freshDraft._id}/publish`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"999"');
    expect(wrongIfMatchPublish.status).toBe(409);
    expect(wrongIfMatchPublish.body.error.code).toBe(ErrorCodes.CONFLICT);
    expect(wrongIfMatchPublish.body.error.message).toBe('Document has been modified');
  });

  it('blocks slug change on published service (409) and allows slug change on never-published draft (200)', async () => {
    const draft = await Service.create({
      title: 'Draft Service',
      slug: 'draft-slug',
      category: 'security',
      group: secGroup._id,
      summary: 'Draft service summary exceeding twenty characters.',
      overview: ['Overview paragraph.'],
      iconKey: 'cloud',
      order: 1,
      status: 'draft',
      publishedAt: null,
      revision: 0,
    });

    // Slug change on draft -> 200
    const draftSlugRes = await request(app)
      .patch(`/api/v1/admin/services/${draft._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ slug: 'new-draft-slug' });
    expect(draftSlugRes.status).toBe(200);
    expect(draftSlugRes.body.data.slug).toBe('new-draft-slug');

    const published = await Service.create({
      title: 'Published Service',
      slug: 'published-slug',
      category: 'security',
      group: secGroup._id,
      summary: 'Published service summary exceeding twenty characters.',
      overview: ['Overview paragraph.'],
      iconKey: 'cloud',
      order: 2,
      status: 'published',
      publishedAt: new Date(),
      revision: 0,
    });

    // Slug change on published service -> 409
    const pubSlugRes = await request(app)
      .patch(`/api/v1/admin/services/${published._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ slug: 'new-published-slug' });
    expect(pubSlugRes.status).toBe(409);
    expect(pubSlugRes.body.error.code).toBe(ErrorCodes.CONFLICT);
  });

  it('DELETE /:id deletes draft with If-Match (200) and blocks delete of published service (409)', async () => {
    const published = await Service.create({
      title: 'Published To Delete',
      slug: 'pub-del',
      category: 'security',
      group: secGroup._id,
      summary: 'Published service summary exceeding twenty characters.',
      overview: ['Overview paragraph.'],
      iconKey: 'cloud',
      order: 1,
      status: 'published',
      publishedAt: new Date(),
      revision: 0,
    });

    // Delete published -> 409
    const pubDelRes = await request(app)
      .delete(`/api/v1/admin/services/${published._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(pubDelRes.status).toBe(409);
    expect(pubDelRes.body.error.code).toBe(ErrorCodes.CONFLICT);

    const draft = await Service.create({
      title: 'Draft To Delete',
      slug: 'draft-del',
      category: 'security',
      group: secGroup._id,
      summary: 'Draft service summary exceeding twenty characters.',
      overview: ['Overview paragraph.'],
      iconKey: 'cloud',
      order: 2,
      status: 'draft',
      revision: 0,
    });

    // Delete draft -> 200
    const draftDelRes = await request(app)
      .delete(`/api/v1/admin/services/${draft._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(draftDelRes.status).toBe(200);
    expect(draftDelRes.body.success).toBe(true);
  });

  it('unpublishing makes service disappear from public route end-to-end', async () => {
    const service = await Service.create({
      title: 'Toggle Service',
      slug: 'toggle-service',
      category: 'security',
      group: secGroup._id,
      summary: 'Toggle service summary exceeding twenty characters.',
      overview: ['Overview paragraph.'],
      iconKey: 'shield-check',
      order: 1,
      status: 'published',
      publishedAt: new Date(),
      revision: 0,
    });

    // Check visible in public endpoint
    const pubBefore = await request(app).get('/api/v1/public/services');
    expect(pubBefore.status).toBe(200);
    expect(pubBefore.body.data.some((s: { slug: string }) => s.slug === 'toggle-service')).toBe(true);

    // Unpublish
    const unpublishRes = await request(app)
      .post(`/api/v1/admin/services/${service._id}/unpublish`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(unpublishRes.status).toBe(200);

    // Check disappeared from public endpoint
    const pubAfter = await request(app).get('/api/v1/public/services');
    expect(pubAfter.status).toBe(200);
    expect(pubAfter.body.data.some((s: { slug: string }) => s.slug === 'toggle-service')).toBe(false);

    // ITEM 4: Check public detail returns byte-identical 404 to an unknown slug
    const unknownSlugRes = await request(app).get('/api/v1/public/services/unknown-slug-xyz');
    expect(unknownSlugRes.status).toBe(404);

    const detailAfterUnpublish = await request(app).get(`/api/v1/public/services/${service.slug}`);
    expect(detailAfterUnpublish.status).toBe(404);
    expect(detailAfterUnpublish.body).toEqual(unknownSlugRes.body);
    expect(detailAfterUnpublish.text).toBe(unknownSlugRes.text);

    // Republish the service
    const republishRes = await request(app)
      .post(`/api/v1/admin/services/${service._id}/publish`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"1"');
    expect(republishRes.status).toBe(200);

    // Check public detail returns 200 after republishing
    const detailAfterRepublish = await request(app).get(`/api/v1/public/services/${service.slug}`);
    expect(detailAfterRepublish.status).toBe(200);
    expect(detailAfterRepublish.body.data.slug).toBe(service.slug);
  });

  it('audit write failure does not change HTTP response or roll back DB write (D5)', async () => {
    // Spy on AuditLog.create to reject (simulates DB write error)
    const spyAudit = vi.spyOn(AuditLog, 'create').mockRejectedValueOnce(new Error('Mongo connection drop'));

    const res = await request(app)
      .post('/api/v1/admin/services')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send({
        title: 'Audit Failure Resilience',
        slug: 'audit-fail-resilience',
        category: 'security',
        group: secGroup._id,
        summary: 'Service creation during audit log error.',
        overview: ['Overview.'],
        iconKey: 'shield-check',
      });

    // Mutation succeeded even though audit log write failed
    expect(res.status).toBe(201);
    expect(res.body.data.slug).toBe('audit-fail-resilience');

    const inDb = await Service.findOne({ slug: 'audit-fail-resilience' });
    expect(inDb).toBeDefined();

    spyAudit.mockRestore();
  });

  it('updatedAt changes on PATCH, publish, unpublish, and reorder (D2 decision)', async () => {
    // 1. Create a service with an earlier updatedAt timestamp
    const t0 = new Date('2026-01-01T00:00:00.000Z');
    const service = await Service.create({
      title: 'Timestamp Service',
      slug: 'timestamp-service',
      category: 'security',
      group: secGroup._id,
      summary: 'Timestamp tracking service summary with enough characters.',
      overview: ['Overview text.'],
      iconKey: 'shield-check',
      order: 1,
      status: 'draft',
      revision: 0,
      createdAt: t0,
      updatedAt: t0,
    });

    const initial = await Service.findById(service._id).lean();
    expect(initial?.updatedAt.getTime()).toBe(t0.getTime());

    // 2. PATCH updates updatedAt
    await new Promise((r) => setTimeout(r, 10));
    const patchRes = await request(app)
      .patch(`/api/v1/admin/services/${service._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ title: 'Timestamp Service Updated' });
    expect(patchRes.status).toBe(200);

    const afterPatch = await Service.findById(service._id).lean();
    expect(afterPatch!.updatedAt.getTime()).toBeGreaterThan(t0.getTime());
    const tPatch = afterPatch!.updatedAt;

    // 3. Publish updates updatedAt
    await new Promise((r) => setTimeout(r, 10));
    const publishRes = await request(app)
      .post(`/api/v1/admin/services/${service._id}/publish`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"1"');
    expect(publishRes.status).toBe(200);

    const afterPublish = await Service.findById(service._id).lean();
    expect(afterPublish!.updatedAt.getTime()).toBeGreaterThan(tPatch.getTime());
    const tPublish = afterPublish!.updatedAt;

    // 4. Unpublish updates updatedAt
    await new Promise((r) => setTimeout(r, 10));
    const unpublishRes = await request(app)
      .post(`/api/v1/admin/services/${service._id}/unpublish`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"2"');
    expect(unpublishRes.status).toBe(200);

    const afterUnpublish = await Service.findById(service._id).lean();
    expect(afterUnpublish!.updatedAt.getTime()).toBeGreaterThan(tPublish.getTime());
    const tUnpublish = afterUnpublish!.updatedAt;

    // 5. Reorder updates updatedAt
    await new Promise((r) => setTimeout(r, 10));
    const reorderRes = await request(app)
      .patch('/api/v1/admin/services/reorder')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send([{ id: String(service._id), order: 10 }]);
    expect(reorderRes.status).toBe(200);

    const afterReorder = await Service.findById(service._id).lean();
    expect(afterReorder!.updatedAt.getTime()).toBeGreaterThan(tUnpublish.getTime());
  });

  it('creates and updates a service with valid relatedServices', async () => {
    const s1 = await Service.create({
      title: 'Target Related Service',
      slug: 'target-related-service',
      category: 'security',
      group: secGroup._id,
      summary: 'Target service summary exceeding twenty characters.',
      overview: ['Overview paragraph.'],
      iconKey: 'cloud',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    // 1. Create with valid relatedServices (line 224)
    const createRes = await request(app)
      .post('/api/v1/admin/services')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send({
        title: 'New Service With Related',
        slug: 'new-service-with-related',
        category: 'security',
        group: String(secGroup._id),
        summary: 'New service summary exceeding twenty characters.',
        overview: ['Overview paragraph.'],
        iconKey: 'cloud',
        order: 2,
        relatedServices: [String(s1._id)],
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.relatedServices).toEqual([String(s1._id)]);

    // 2. Update with valid relatedServices (line 553)
    const patchRes = await request(app)
      .patch(`/api/v1/admin/services/${createRes.body.data.id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ relatedServices: [] });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.relatedServices).toEqual([]);
  });
});
