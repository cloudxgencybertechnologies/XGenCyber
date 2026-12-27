import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { Setting, Faq, Service, ServiceGroup } from '../models/index.js';
import { runContentImport } from '../scripts/importContent.js';

describe('ITEM B (Part 1): Content Importer Validation & Dry Run', () => {
  let dbHandle: TestDatabaseHandle;
  let revalidateMock: ReturnType<typeof vi.fn>;
  let groupId: mongoose.Types.ObjectId;

  const validHero = {
    label: 'Cybersecurity + AI',
    headlineParts: { regular: 'We build AI, and we keep it', italicAccent: 'secure.' },
    subtext: 'We test applications, cloud environments and AI systems.',
    primaryCta: { label: 'Explore Services', href: '/services' },
    secondaryCta: { label: 'Talk to Us', href: '/contact' },
    note: 'Scoped engagements.',
  };

  const validFaq = {
    scope: 'home' as const,
    order: 1,
    question: 'What is penetration testing?',
    answer: 'A penetration test actively tests security defenses.',
  };

  const validContentJson = JSON.stringify({
    settings: { 'home.hero': validHero },
    faqs: [validFaq],
    services: [
      {
        slug: 'test-service-1',
        overview: ['Detailed overview paragraph one for test service.'],
        deliverables: ['Full test report'],
      },
    ],
  });

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await Setting.createIndexes();
    await Faq.createIndexes();
    await Service.createIndexes();
    await ServiceGroup.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    revalidateMock = vi.fn().mockResolvedValue(undefined);
    await Setting.deleteMany({});
    await Faq.deleteMany({});
    await Service.deleteMany({});
    await ServiceGroup.deleteMany({});

    const group = await ServiceGroup.create({
      name: 'Assess',
      slug: 'assess',
      category: 'security',
      order: 1,
    });
    groupId = group._id as mongoose.Types.ObjectId;

    await Service.create({
      title: 'Test Service 1',
      slug: 'test-service-1',
      category: 'security',
      group: groupId,
      summary: 'Summary of test service one for validation checks.',
      overview: ['[TO BE WRITTEN BY OWNER]'],
      iconKey: 'globe',
      order: 1,
      status: 'published',
      revision: 0,
    });
  });

  it('1. dry run writes nothing', async () => {
    const res = await runContentImport(
      { rawJson: validContentJson, apply: false },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(res.success).toBe(true);
    expect(res.dryRun).toBe(true);
    expect(await Setting.countDocuments({})).toBe(0);
    expect(await Faq.countDocuments({})).toBe(0);
    const svc = await Service.findOne({ slug: 'test-service-1' });
    expect(svc?.overview).toEqual(['[TO BE WRITTEN BY OWNER]']);
    expect(revalidateMock).not.toHaveBeenCalled();
  });

  it('2. --apply without --confirm-db refuses', async () => {
    const res = await runContentImport(
      { rawJson: validContentJson, apply: true },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(res.success).toBe(false);
    expect(res.refused).toBe(true);
    expect(await Setting.countDocuments({})).toBe(0);
  });

  it('3. wrong --confirm-db refuses', async () => {
    const res = await runContentImport(
      { rawJson: validContentJson, apply: true, confirmDb: 'wrong_db_name' },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(res.success).toBe(false);
    expect(res.refused).toBe(true);
    expect(await Setting.countDocuments({})).toBe(0);
  });

  it('4. invalid content (html tag, over-length answer, unknown field, bad slug) lists JSON paths and writes nothing', async () => {
    const invalidJson = JSON.stringify({
      settings: {
        'home.hero': { ...validHero, label: 'Hero <script>alert(1)</script>' },
      },
      faqs: [{ ...validFaq, answer: 'x'.repeat(801) }],
      services: [
        { slug: 'Invalid_Slug!', overview: ['Valid overview'] },
        { slug: 'test-service-1', unknownField: true },
      ],
      unknownTopLevel: true,
    });

    const res = await runContentImport(
      { rawJson: invalidJson, apply: true, confirmDb: dbHandle.dbName },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(res.success).toBe(false);
    expect(res.validationErrors).toBeDefined();
    const paths = res.validationErrors!.map((e) => e.path);
    expect(paths.some((p) => p.includes('home.hero'))).toBe(true);
    expect(paths.some((p) => p.includes('faqs[0].answer'))).toBe(true);
    expect(paths.some((p) => p.includes('services[0].slug'))).toBe(true);
    expect(paths.some((p) => p.includes('services[1].unknownField'))).toBe(true);
    expect(paths.some((p) => p.includes('unknownTopLevel'))).toBe(true);
    expect(await Setting.countDocuments({})).toBe(0);
  });

  it('11. unknown slug is reported and skipped', async () => {
    const unknownJson = JSON.stringify({
      services: [{ slug: 'non-existent-service-slug', overview: ['Some overview'] }],
    });
    const res = await runContentImport(
      { rawJson: unknownJson, apply: true, confirmDb: dbHandle.dbName },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(res.stats.servicesUnknown).toBe(1);
    expect(res.actions.some((a) => a.action === 'UNKNOWN-slug')).toBe(true);
  });
});
