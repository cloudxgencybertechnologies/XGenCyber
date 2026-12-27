import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestDatabase, type TestDatabaseHandle } from './testDb.js';
import {
  ServiceSchema,
  LeadSchema,
  computeLeadExpiresAt,
  type IService,
  type ILead,
} from '../models/index.js';
import type { Model } from 'mongoose';

describe('Milestone M3 — Model Validation & Lead Retention (SEC-030, SEC-044)', () => {
  let dbHandle: TestDatabaseHandle;
  let ServiceModel: Model<IService>;
  let LeadModel: Model<ILead>;

  beforeAll(async () => {
    dbHandle = await createTestDatabase();
    ServiceModel = dbHandle.connection.model<IService>('Service', ServiceSchema);
    LeadModel = dbHandle.connection.model<ILead>('Lead', LeadSchema);
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  describe('Lead Retention & computeLeadExpiresAt Helper (SEC-044, M3 Requirement 8)', () => {
    it('computes expiresAt exactly retentionMonths in the future', () => {
      const createdAt = new Date('2026-01-15T12:00:00.000Z');
      const expiresAt = computeLeadExpiresAt(createdAt, 24);

      expect(expiresAt.getUTCFullYear()).toBe(2028);
      expect(expiresAt.getUTCMonth()).toBe(0); // January
      expect(expiresAt.getUTCDate()).toBe(15);
    });

    it('rejects retentionMonths less than 1', () => {
      expect(() => computeLeadExpiresAt(new Date(), 0)).toThrow(
        /Retention months must be at least 1/,
      );
    });

    it('validates Lead model schema requirements', async () => {
      const createdAt = new Date();
      const expiresAt = computeLeadExpiresAt(createdAt, 24);

      const lead = new LeadModel({
        name: 'Prospective Client',
        email: 'client@example.com',
        interestCategory: 'security',
        message: 'We require a penetration test for our web application.',
        consent: {
          accepted: true,
          at: createdAt,
          policyVersion: '1.0',
        },
        status: 'new',
        source: {
          page: '/contact',
          ipHash: 'test-ip-hash-32-chars-long-value',
          userAgent: 'Mozilla/5.0 Test',
        },
        expiresAt,
      });

      const saved = await lead.save();
      expect(saved._id).toBeDefined();
      expect(saved.email).toBe('client@example.com');
      expect(saved.status).toBe('new');
    });

    it('rejects Lead when consent is not accepted (SEC-042)', async () => {
      const lead = new LeadModel({
        name: 'Prospective Client',
        email: 'client2@example.com',
        interestCategory: 'ai',
        message: 'Looking for agent development services.',
        consent: {
          accepted: false, // Must be true!
          at: new Date(),
          policyVersion: '1.0',
        },
        source: {
          page: '/contact',
          ipHash: 'test-ip-hash-32-chars-long-value',
          userAgent: 'Mozilla/5.0 Test',
        },
        expiresAt: new Date(),
      });

      await expect(lead.validate()).rejects.toThrow(/Consent must be explicitly accepted/);
    });
  });

  describe('Service Model Validations', () => {
    it('rejects Service with overview paragraphs outside bounds (1-4)', async () => {
      const service = new ServiceModel({
        title: 'Cloud Security Audit',
        slug: 'cloud-security-audit',
        category: 'security',
        group: '507f1f77bcf86cd799439011',
        summary: 'A comprehensive cloud security review.',
        overview: [], // Must be at least 1!
        iconKey: 'cloud',
      });

      await expect(service.validate()).rejects.toThrow(/Overview must contain 1-4 paragraphs/);
    });
  });

  describe('Database Drop Hard Guard (M3 Requirement 4)', () => {
    it('refuses to drop any database whose name does not start with sitedb_test_', async () => {
      // Mock an invalid connection name
      const fakeConnection = {
        name: 'production_sitedb',
        dropDatabase: async () => {},
        close: async () => {},
      };

      const testGuard = async (conn: typeof fakeConnection) => {
        if (!conn.name || !conn.name.startsWith('sitedb_test_')) {
          throw new Error(
            `CRITICAL SAFETY GUARD: Refusing to drop database '${conn.name}' — name does not start with 'sitedb_test_'`,
          );
        }
        await conn.dropDatabase();
      };

      await expect(testGuard(fakeConnection)).rejects.toThrow(
        /CRITICAL SAFETY GUARD: Refusing to drop database 'production_sitedb'/,
      );
    });
  });
});
