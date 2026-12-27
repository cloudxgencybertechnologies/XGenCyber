import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';
import {
  ServiceGroup,
  Service,
  Setting,
  TeamMember,
  Faq,
} from '../models/index.js';
import {
  PublicServiceGroupSchema,
  PublicServiceCardSchema,
  PublicServiceDetailSchema,
  PublicTeamMemberSchema,
  PublicFaqSchema,
  SettingSchemaMap,
  ErrorCodes,
} from '@site/shared';
import { PUBLIC_SETTING_KEYS } from '../routes/public/read.js';

describe('Milestone M5 — Public Read Routes (ITEM E)', () => {
  let dbHandle: TestDatabaseHandle;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await ServiceGroup.createIndexes();
    await Service.createIndexes();
    await Setting.createIndexes();
    await TeamMember.createIndexes();
    await Faq.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    await ServiceGroup.deleteMany({});
    await Service.deleteMany({});
    await Setting.deleteMany({});
    await TeamMember.deleteMany({});
    await Faq.deleteMany({});
  });

  it('only published items appear; a draft is absent from list, detail, and related', async () => {
    const app = createApp({ env: mockTestEnv });

    const group = await ServiceGroup.create({
      name: 'Cloud Security',
      slug: 'cloud-security',
      category: 'security',
      order: 1,
    });

    // 1. Published related service
    const publishedRelated = await Service.create({
      title: 'Cloud Compliance',
      slug: 'cloud-compliance',
      category: 'security',
      group: group._id,
      summary: 'Compliance auditing for AWS and GCP environments.',
      overview: ['Audit overview content.'],
      audience: [{ title: 'CISO', text: 'Security executives' }],
      deliverables: ['Audit report'],
      processSteps: [{ title: 'Assessment', text: 'Review' }],
      standards: ['SOC2'],
      faqs: [{ question: 'Is it certified?', answer: 'Yes' }],
      iconKey: 'shield-check',
      order: 1,
      status: 'published',
      publishedAt: new Date(),
    });

    // 2. Draft related service
    const draftRelated = await Service.create({
      title: 'Secret Draft Tool',
      slug: 'secret-draft-tool',
      category: 'security',
      group: group._id,
      summary: 'Unpublished draft tool summary text here.',
      overview: ['Draft overview paragraph.'],
      iconKey: 'cloud',
      order: 2,
      status: 'draft',
    });

    // 3. Main published service referencing both related services
    await Service.create({
      title: 'Cloud Penetration Testing',
      slug: 'cloud-penetration-testing',
      category: 'security',
      group: group._id,
      summary: 'Thorough cloud infrastructure penetration testing.',
      overview: ['Comprehensive pentest overview.'],
      audience: [{ title: 'DevOps', text: 'Infrastructure engineers' }],
      deliverables: ['Executive Report', 'Technical Findings'],
      processSteps: [{ title: 'Reconnaissance', text: 'Discovery phase' }],
      standards: ['OWASP Top 10'],
      faqs: [{ question: 'Duration?', answer: 'Two weeks' }],
      iconKey: 'shield-check',
      relatedServices: [publishedRelated._id, draftRelated._id],
      order: 3,
      status: 'published',
      publishedAt: new Date(),
    });

    // Published and draft TeamMember
    await TeamMember.create({
      name: 'Published Engineer',
      roleTitle: 'Security Lead',
      bio: 'Bio text',
      initials: 'PE',
      order: 1,
      status: 'published',
    });
    await TeamMember.create({
      name: 'Draft Intern',
      roleTitle: 'Intern',
      bio: 'Bio text',
      initials: 'DI',
      order: 2,
      status: 'draft',
    });

    // Published and draft Faq
    await Faq.create({
      question: 'Published Question?',
      answer: 'Answer text',
      scope: 'home',
      order: 1,
      status: 'published',
    });
    await Faq.create({
      question: 'Draft Question?',
      answer: 'Draft answer text',
      scope: 'home',
      order: 2,
      status: 'draft',
    });

    // Verify /services list: draftRelated must be absent
    const servicesRes = await request(app).get('/api/v1/public/services');
    expect(servicesRes.status).toBe(200);
    const serviceSlugs = servicesRes.body.data.map((s: { slug: string }) => s.slug);
    expect(serviceSlugs).toContain('cloud-compliance');
    expect(serviceSlugs).toContain('cloud-penetration-testing');
    expect(serviceSlugs).not.toContain('secret-draft-tool');

    // Verify /services/:slug detail: draftRelated must return 404
    const detailDraftRes = await request(app).get('/api/v1/public/services/secret-draft-tool');
    expect(detailDraftRes.status).toBe(404);

    // Verify main service relatedServices: draftRelated must NEVER appear in related
    const detailMainRes = await request(app).get('/api/v1/public/services/cloud-penetration-testing');
    expect(detailMainRes.status).toBe(200);
    const relatedSlugs = detailMainRes.body.data.relatedServices.map((r: { slug: string }) => r.slug);
    expect(relatedSlugs).toContain('cloud-compliance');
    expect(relatedSlugs).not.toContain('secret-draft-tool');

    // Verify /team: draft intern must be absent
    const teamRes = await request(app).get('/api/v1/public/team');
    expect(teamRes.status).toBe(200);
    const teamNames = teamRes.body.data.map((m: { name: string }) => m.name);
    expect(teamNames).toContain('Published Engineer');
    expect(teamNames).not.toContain('Draft Intern');

    // Verify /faqs: draft FAQ must be absent
    const faqsRes = await request(app).get('/api/v1/public/faqs');
    expect(faqsRes.status).toBe(200);
    const faqQuestions = faqsRes.body.data.map((f: { question: string }) => f.question);
    expect(faqQuestions).toContain('Published Question?');
    expect(faqQuestions).not.toContain('Draft Question?');
  });

  it('the 404 bodies for draft and unknown slug are byte-equal', async () => {
    const app = createApp({ env: mockTestEnv });

    const group = await ServiceGroup.create({
      name: 'Advisory',
      slug: 'advisory',
      category: 'security',
      order: 1,
    });

    await Service.create({
      title: 'Secret Advisory',
      slug: 'secret-advisory',
      category: 'security',
      group: group._id,
      summary: 'Unpublished draft summary.',
      overview: ['Advisory overview paragraph.'],
      iconKey: 'shield-check',
      order: 1,
      status: 'draft',
    });

    const unknownRes = await request(app).get('/api/v1/public/services/completely-unknown-slug');
    const draftRes = await request(app).get('/api/v1/public/services/secret-advisory');

    expect(unknownRes.status).toBe(404);
    expect(draftRes.status).toBe(404);
    expect(unknownRes.text).toBe(draftRes.text);
    expect(unknownRes.body).toEqual({
      error: { code: ErrorCodes.NOT_FOUND, message: 'Not found' },
    });
  });

  it('group without category returns 400 VALIDATION_ERROR', async () => {
    const app = createApp({ env: mockTestEnv });

    const res = await request(app).get('/api/v1/public/services?group=cloud-security');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
  });

  it('unknown query param returns 400 VALIDATION_ERROR', async () => {
    const app = createApp({ env: mockTestEnv });

    const res = await request(app).get('/api/v1/public/services?category=security&unexpectedParam=value');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
  });

  it('?category[$ne]=x returns 400 VALIDATION_ERROR (NoSQL operator in query)', async () => {
    const app = createApp({ env: mockTestEnv });

    const res = await request(app).get('/api/v1/public/services?category[$ne]=security');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
  });

  it('NoSQL injection defense (SEC-031): queries like ?status[$ne]=x and bodies with operator objects are NOT trusted, return 400, and never return data', async () => {
    const app = createApp({ env: mockTestEnv });

    // 1. Query with ?status[$ne]=draft returns 400
    const queryRes = await request(app).get('/api/v1/public/services?status[$ne]=draft');
    expect(queryRes.status).toBe(400);
    expect(queryRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    expect(queryRes.body.data).toBeUndefined();

    // 2. Body with operator object { $ne: 'something' } returns 400
    const bodyRes = await request(app)
      .post('/api/v1/public/leads')
      .send({
        name: { $ne: 'admin' },
        email: 'attacker@example.com',
        services: ['cloud-penetration-testing'],
        message: 'A message exceeding the twenty character minimum length requirement.',
        token: 'test-token',
      });
    expect(bodyRes.status).toBe(400);
    expect(bodyRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    expect(bodyRes.body.data).toBeUndefined();
  });

  it('settings allowlist exact, site.notifications absent even when stored', async () => {
    const app = createApp({ env: mockTestEnv });

    await Setting.create({
      key: 'site.contact',
      value: {
        email: 'contact@company.com',
        phone: '+1 555 123 4567',
        responseTime: 'Within 24 hours',
      },
    });

    await Setting.create({
      key: 'site.social',
      value: {
        linkedin: 'https://linkedin.com/company/example',
        github: 'https://github.com/example',
      },
    });

    await Setting.create({
      key: 'site.notifications',
      value: {
        leadRecipients: ['admin@company.com', 'security@company.com'],
      },
    });

    const res = await request(app).get('/api/v1/public/settings');
    expect(res.status).toBe(200);

    const keys = Object.keys(res.body.data);
    expect(keys).toContain('site.contact');
    expect(keys).toContain('site.social');
    expect(keys).not.toContain('site.notifications');
    for (const k of keys) {
      expect((PUBLIC_SETTING_KEYS as readonly string[]).includes(k)).toBe(true);
    }
  });

  it('GET /api/v1/public/settings returns 200 with at least two public settings (site.contact and company.story)', async () => {
    const app = createApp({ env: mockTestEnv });

    await Setting.create({
      key: 'site.contact',
      value: {
        email: 'security@example.com',
      },
    });

    await Setting.create({
      key: 'company.story',
      value: {
        paragraphs: ['We provide specialized cybersecurity and AI solutions.'],
        facts: [],
      },
    });

    const res = await request(app).get('/api/v1/public/settings');
    expect(res.status).toBe(200);
    expect(res.body.data['site.contact']).toBeDefined();
    expect(res.body.data['company.story']).toBeDefined();
  });

  it('an invalid stored setting is omitted and the rest still return 200', async () => {
    const app = createApp({ env: mockTestEnv });

    // Valid setting 1
    await Setting.create({
      key: 'site.contact',
      value: {
        email: 'contact@company.com',
      },
    });

    // Valid setting 2
    await Setting.create({
      key: 'company.story',
      value: {
        paragraphs: ['Valid company story paragraph.'],
        facts: [],
      },
    });

    // Malformed setting (linkedin is not a valid URL)
    await Setting.create({
      key: 'site.social',
      value: {
        linkedin: 'not-a-url',
      },
    });

    const res = await request(app).get('/api/v1/public/settings');
    expect(res.status).toBe(200);
    expect(res.body.data['site.contact']).toBeDefined();
    expect(res.body.data['company.story']).toBeDefined();
    expect(res.body.data['site.social']).toBeUndefined();
  });

  it('a deep key scan of every response finds none of _id, __v, status, createdBy, updatedBy, passwordHash, ipHash', async () => {
    const app = createApp({ env: mockTestEnv });

    const group = await ServiceGroup.create({
      name: 'AI Engineering',
      slug: 'ai-engineering',
      category: 'ai',
      order: 1,
    });

    await Service.create({
      title: 'LLM Security Audit',
      slug: 'llm-security-audit',
      category: 'ai',
      group: group._id,
      summary: 'Adversarial evaluation and red teaming for LLMs.',
      overview: ['Overview text.'],
      audience: [{ title: 'ML Ops', text: 'Engineers' }],
      deliverables: ['Audit Report'],
      processSteps: [{ title: 'Evaluation', text: 'Testing' }],
      standards: ['OWASP LLM 01'],
      faqs: [{ question: 'Automated?', answer: 'No' }],
      iconKey: 'bot',
      order: 1,
      status: 'published',
      publishedAt: new Date(),
    });

    await TeamMember.create({
      name: 'Bob Ross',
      roleTitle: 'Security Researcher',
      bio: 'Bio text',
      initials: 'BR',
      order: 1,
      status: 'published',
    });

    await Faq.create({
      question: 'General question?',
      answer: 'General answer',
      scope: 'home',
      order: 1,
      status: 'published',
    });

    await Setting.create({
      key: 'site.contact',
      value: { email: 'hello@company.com' },
    });

    const endpoints = [
      '/api/v1/public/groups',
      '/api/v1/public/services',
      '/api/v1/public/services/llm-security-audit',
      '/api/v1/public/settings',
      '/api/v1/public/team',
      '/api/v1/public/faqs',
    ];

    const forbiddenKeys = ['_id', '__v', 'status', 'createdBy', 'updatedBy', 'passwordHash', 'ipHash'];

    function scanKeys(val: unknown, acc: string[] = []): string[] {
      if (typeof val === 'object' && val !== null) {
        if (Array.isArray(val)) {
          for (const item of val) scanKeys(item, acc);
        } else {
          for (const [k, v] of Object.entries(val)) {
            if (forbiddenKeys.includes(k)) acc.push(k);
            scanKeys(v, acc);
          }
        }
      }
      return acc;
    }

    for (const ep of endpoints) {
      const res = await request(app).get(ep);
      expect(res.status).toBe(200);
      const found = scanKeys(res.body);
      expect(found, `Forbidden keys in response for ${ep}`).toEqual([]);
    }
  });

  it('every response parses with its @site/shared public schema', async () => {
    const app = createApp({ env: mockTestEnv });

    const group = await ServiceGroup.create({
      name: 'Cyber Solutions',
      slug: 'cyber-solutions',
      category: 'security',
      order: 1,
    });

    await Service.create({
      title: 'Zero Trust Architecture',
      slug: 'zero-trust-architecture',
      category: 'security',
      group: group._id,
      summary: 'Enterprise zero trust design and rollout.',
      overview: ['Overview text.'],
      audience: [{ title: 'Enterprise Architects', text: 'Designers' }],
      deliverables: ['Blueprint'],
      processSteps: [{ title: 'Assessment', text: 'Baseline review' }],
      standards: ['NIST 800-207'],
      faqs: [{ question: 'Cloud native?', answer: 'Yes' }],
      iconKey: 'shield-check',
      order: 1,
      status: 'published',
      publishedAt: new Date(),
    });

    await TeamMember.create({
      name: 'Dr. Jane Doe',
      roleTitle: 'Principal Cryptographer',
      bio: 'Post-quantum crypto specialist.',
      credentials: ['PhD', 'CISSP'],
      initials: 'JD',
      order: 1,
      status: 'published',
    });

    await Faq.create({
      question: 'Do you offer emergency incident response?',
      answer: 'Yes, 24/7 hotline available for retained clients.',
      scope: 'home',
      order: 1,
      status: 'published',
    });

    await Setting.create({
      key: 'site.contact',
      value: { email: 'info@site.com' },
    });

    // 1. /groups
    const groupsRes = await request(app).get('/api/v1/public/groups');
    expect(groupsRes.status).toBe(200);
    for (const item of groupsRes.body.data) {
      expect(PublicServiceGroupSchema.safeParse(item).success).toBe(true);
    }

    // 2. /services
    const servicesRes = await request(app).get('/api/v1/public/services');
    expect(servicesRes.status).toBe(200);
    for (const item of servicesRes.body.data) {
      expect(PublicServiceCardSchema.safeParse(item).success).toBe(true);
    }

    // 3. /services/:slug
    const detailRes = await request(app).get('/api/v1/public/services/zero-trust-architecture');
    expect(detailRes.status).toBe(200);
    expect(PublicServiceDetailSchema.safeParse(detailRes.body.data).success).toBe(true);

    // 4. /settings
    const settingsRes = await request(app).get('/api/v1/public/settings');
    expect(settingsRes.status).toBe(200);
    for (const [key, val] of Object.entries(settingsRes.body.data)) {
      const schema = SettingSchemaMap[key as keyof typeof SettingSchemaMap];
      expect(schema).toBeDefined();
      expect(schema.safeParse(val).success).toBe(true);
    }

    // 5. /team
    const teamRes = await request(app).get('/api/v1/public/team');
    expect(teamRes.status).toBe(200);
    for (const item of teamRes.body.data) {
      expect(PublicTeamMemberSchema.safeParse(item).success).toBe(true);
    }

    // 6. /faqs
    const faqsRes = await request(app).get('/api/v1/public/faqs?scope=home');
    expect(faqsRes.status).toBe(200);
    for (const item of faqsRes.body.data) {
      expect(PublicFaqSchema.safeParse(item).success).toBe(true);
    }
  });

  it('a foreign Origin gets no CORS headers', async () => {
    const app = createApp({ env: mockTestEnv });

    const res = await request(app)
      .get('/api/v1/public/groups')
      .set('Origin', 'https://foreign-attacker.com');

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('the 121st request in a minute -> 429 with Retry-After', async () => {
    const app = createApp({ env: mockTestEnv });

    for (let i = 0; i < 120; i++) {
      const res = await request(app).get('/api/v1/public/groups');
      expect(res.status).toBe(200);
    }

    const blockedRes = await request(app).get('/api/v1/public/groups');
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.body.error.code).toBe(ErrorCodes.RATE_LIMITED);
    expect(blockedRes.headers['retry-after']).toBeDefined();
    const retryAfter = Number(blockedRes.headers['retry-after']);
    expect(Number.isInteger(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThan(0);
  });
});
