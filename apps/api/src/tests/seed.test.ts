import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestDatabase, type TestDatabaseHandle } from './testDb.js';
import {
  ServiceGroupSchema,
  ServiceSchema,
  type IServiceGroup,
  type IService,
} from '../models/index.js';
import { seedDatabase } from '../scripts/seed.js';
import { ServicePublishValidationSchema } from '@site/shared';
import type { Model } from 'mongoose';

describe('Milestone M3 — Seed Script & Idempotency (M3 Requirement 9, docs/CONTENT.md)', () => {
  let dbHandle: TestDatabaseHandle;
  let ServiceGroupModel: Model<IServiceGroup>;
  let ServiceModel: Model<IService>;

  beforeAll(async () => {
    dbHandle = await createTestDatabase();
    ServiceGroupModel = dbHandle.connection.model<IServiceGroup>(
      'ServiceGroup',
      ServiceGroupSchema,
    );
    ServiceModel = dbHandle.connection.model<IService>('Service', ServiceSchema);
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  it('running seed yields 9 groups and 18 services', async () => {
    const result = await seedDatabase({
      isProduction: false,
      ServiceGroupModel,
      ServiceModel,
    });

    expect(result.groupsCount).toBe(9);
    expect(result.servicesCount).toBe(18);

    const countGroups = await ServiceGroupModel.countDocuments();
    const countServices = await ServiceModel.countDocuments();
    expect(countGroups).toBe(9);
    expect(countServices).toBe(18);
  });

  it('running seed twice yields exactly 9 groups and 18 services (idempotency)', async () => {
    const secondResult = await seedDatabase({
      isProduction: false,
      ServiceGroupModel,
      ServiceModel,
    });

    expect(secondResult.groupsCount).toBe(9);
    expect(secondResult.servicesCount).toBe(18);

    const countGroups = await ServiceGroupModel.countDocuments();
    const countServices = await ServiceModel.countDocuments();
    expect(countGroups).toBe(9);
    expect(countServices).toBe(18);
  });

  it('a manual edit survives a re-seed', async () => {
    const targetSlug = 'web-application-penetration-testing';
    const customSummary = 'Custom manually updated summary for testing edit survival.';

    // Admin manually updates the service summary
    await ServiceModel.updateOne(
      { slug: targetSlug },
      { $set: { summary: customSummary } },
    );

    // Re-run the seed script
    await seedDatabase({
      isProduction: false,
      ServiceGroupModel,
      ServiceModel,
    });

    // Verify the manual edit was preserved and not overwritten
    const doc = await ServiceModel.findOne({ slug: targetSlug });
    expect(doc?.summary).toBe(customSummary);
  });

  it('all development seeded services pass ServicePublishValidationSchema', async () => {
    const services = await ServiceModel.find({});
    expect(services.length).toBe(18);

    for (const service of services) {
      expect(service.status).toBe('published');
      expect(service.publishedAt).toBeInstanceOf(Date);
      expect(service.overview).toEqual(['[TO BE WRITTEN BY OWNER]']);

      // Validate publish readiness using shared schema
      const validation = ServicePublishValidationSchema.safeParse({
        summary: service.summary,
        overview: service.overview,
        group: String(service.group),
        iconKey: service.iconKey,
      });

      expect(validation.success).toBe(true);
    }
  });

  it('production seed creates all services as draft with publishedAt null', async () => {
    const prodDbHandle = await createTestDatabase();
    try {
      const ProdGroupModel = prodDbHandle.connection.model<IServiceGroup>(
        'ServiceGroup',
        ServiceGroupSchema,
      );
      const ProdServiceModel = prodDbHandle.connection.model<IService>(
        'Service',
        ServiceSchema,
      );

      const result = await seedDatabase({
        isProduction: true,
        ServiceGroupModel: ProdGroupModel,
        ServiceModel: ProdServiceModel,
      });

      expect(result.groupsCount).toBe(9);
      expect(result.servicesCount).toBe(18);

      const allServices = await ProdServiceModel.find({});
      for (const service of allServices) {
        expect(service.status).toBe('draft');
        expect(service.publishedAt).toBeNull();
      }
    } finally {
      await prodDbHandle.dropAndClose();
    }
  });
});
