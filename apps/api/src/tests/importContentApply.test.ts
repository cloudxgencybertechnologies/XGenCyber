import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { Setting, Faq, Service, ServiceGroup, TeamMember } from '../models/index.js';
import { runContentImport } from '../scripts/importContent.js';

describe('ITEM B (Part 2): Content Importer Apply & Idempotency', () => {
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
    await TeamMember.createIndexes();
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
    await TeamMember.deleteMany({});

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

    await Service.create({
      title: 'Test Service 2',
      slug: 'test-service-2',
      category: 'security',
      group: groupId,
      summary: 'Summary of test service two for validation checks.',
      overview: ['Already customized overview by owner.'],
      iconKey: 'network',
      order: 2,
      status: 'published',
      revision: 1,
    });

    await TeamMember.create({
      name: 'Alice Security',
      roleTitle: 'Security Lead',
      bio: 'Alice has extensive penetration testing expertise.',
      initials: 'AS',
      order: 1,
      status: 'published',
      revision: 0,
    });
  });

  it('5. apply creates missing settings and FAQs with published status', async () => {
    const res = await runContentImport(
      { rawJson: validContentJson, apply: true, confirmDb: dbHandle.dbName },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(res.success).toBe(true);
    const setting = await Setting.findOne({ key: 'home.hero' });
    expect(setting?.revision).toBe(0);
    const faq = await Faq.findOne({ question: validFaq.question });
    expect(faq?.status).toBe('published');
    expect(faq?.order).toBe(1);
    expect(faq?.revision).toBe(0);
  });

  it('6. second apply = 0 changes (idempotent)', async () => {
    await runContentImport(
      { rawJson: validContentJson, apply: true, confirmDb: dbHandle.dbName },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    const res2 = await runContentImport(
      { rawJson: validContentJson, apply: true, confirmDb: dbHandle.dbName },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(res2.success).toBe(true);
    expect(res2.stats.totalChanges).toBe(0);
  });

  it('7. existing setting is skipped, overwritten only when listed in overwrite-settings', async () => {
    await runContentImport(
      { rawJson: validContentJson, apply: true, confirmDb: dbHandle.dbName },
      { revalidationClient: { revalidate: revalidateMock } },
    );

    const updatedJson = JSON.stringify({
      settings: { 'home.hero': { ...validHero, label: 'Brand New Hero Label' } },
    });

    const resSkip = await runContentImport(
      { rawJson: updatedJson, apply: true, confirmDb: dbHandle.dbName },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(resSkip.stats.settingsSkipped).toBe(1);
    const s1 = await Setting.findOne({ key: 'home.hero' });
    expect((s1?.value as typeof validHero).label).toBe('Cybersecurity + AI');
    expect(s1?.revision).toBe(0);

    const resOverwrite = await runContentImport(
      {
        rawJson: updatedJson,
        apply: true,
        confirmDb: dbHandle.dbName,
        overwriteSettings: ['home.hero'],
      },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(resOverwrite.stats.settingsOverwritten).toBe(1);
    const s2 = await Setting.findOne({ key: 'home.hero' });
    expect((s2?.value as typeof validHero).label).toBe('Brand New Hero Label');
    expect(s2?.revision).toBe(1);
  });

  it('8. existing FAQ with same scope+question is not duplicated', async () => {
    await runContentImport(
      { rawJson: validContentJson, apply: true, confirmDb: dbHandle.dbName },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(await Faq.countDocuments({})).toBe(1);

    const res = await runContentImport(
      { rawJson: validContentJson, apply: true, confirmDb: dbHandle.dbName },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(res.stats.faqsSkipped).toBe(1);
    expect(await Faq.countDocuments({})).toBe(1);
  });

  it('9. service with placeholder overview is replaced and revision +1', async () => {
    const res = await runContentImport(
      { rawJson: validContentJson, apply: true, confirmDb: dbHandle.dbName },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(res.stats.servicesReplaced).toBe(1);
    const svc = await Service.findOne({ slug: 'test-service-1' });
    expect(svc?.overview).toEqual(['Detailed overview paragraph one for test service.']);
    expect(svc?.deliverables).toEqual(['Full test report']);
    expect(svc?.revision).toBe(1);
    expect(svc?.title).toBe('Test Service 1');
    expect(svc?.order).toBe(1);
    expect(svc?.status).toBe('published');
  });

  it('10. edited service is skipped unless overwrite-services is passed', async () => {
    const editJson = JSON.stringify({
      services: [{ slug: 'test-service-2', overview: ['Overwritten overview content'] }],
    });

    const resSkip = await runContentImport(
      { rawJson: editJson, apply: true, confirmDb: dbHandle.dbName },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(resSkip.stats.servicesSkipped).toBe(1);
    let svc2 = await Service.findOne({ slug: 'test-service-2' });
    expect(svc2?.overview).toEqual(['Already customized overview by owner.']);
    expect(svc2?.revision).toBe(1);

    const resOverwrite = await runContentImport(
      { rawJson: editJson, apply: true, confirmDb: dbHandle.dbName, overwriteServices: true },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    expect(resOverwrite.stats.servicesOverwritten).toBe(1);
    svc2 = await Service.findOne({ slug: 'test-service-2' });
    expect(svc2?.overview).toEqual(['Overwritten overview content']);
    expect(svc2?.revision).toBe(2);
  });

  it('12. team collection remains untouched', async () => {
    const countBefore = await TeamMember.countDocuments({});
    await runContentImport(
      { rawJson: validContentJson, apply: true, confirmDb: dbHandle.dbName },
      { revalidationClient: { revalidate: revalidateMock } },
    );
    const countAfter = await TeamMember.countDocuments({});
    expect(countAfter).toBe(countBefore);
  });

  it('13. revalidation batches never exceed 10 paths', async () => {
    const lotsOfServices = Array.from({ length: 25 }, (_, i) => ({
      slug: `gen-service-${i + 1}`,
      overview: [`Overview for service ${i + 1}`],
    }));

    for (let i = 0; i < 25; i++) {
      await Service.create({
        title: `Gen Service ${i + 1}`,
        slug: `gen-service-${i + 1}`,
        category: 'security',
        group: groupId,
        summary: `Summary of gen service ${i + 1} with adequate length.`,
        overview: ['[TO BE WRITTEN BY OWNER]'],
        iconKey: 'globe',
        order: i + 1,
        status: 'published',
        revision: 0,
      });
    }

    const bigJson = JSON.stringify({ services: lotsOfServices });
    await runContentImport(
      { rawJson: bigJson, apply: true, confirmDb: dbHandle.dbName },
      { revalidationClient: { revalidate: revalidateMock } },
    );

    expect(revalidateMock).toHaveBeenCalled();
    for (const call of revalidateMock.mock.calls) {
      const paths = call[0] as string[];
      expect(paths.length).toBeLessThanOrEqual(10);
      expect(paths.length).toBeGreaterThan(0);
    }
  });
});
