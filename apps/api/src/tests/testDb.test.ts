import { describe, it, expect } from 'vitest';
import { buildTestDbUri, getBaseTestUri, createTestDatabase } from './testDb.js';

describe('Test Database Safety Guards (M3.1 Requirement 5)', () => {
  it('strictly uses test-only URI and never falls back to MONGODB_URI dev credentials', () => {
    const originalTestUri = process.env.MONGODB_TEST_URI;
    const originalDevUri = process.env.MONGODB_URI;

    try {
      // Case 1: MONGODB_TEST_URI explicitly configured
      process.env.MONGODB_TEST_URI = 'mongodb://test_user:test_pass@127.0.0.1:27017/sitedb_test';
      process.env.MONGODB_URI = 'mongodb://dev_user:dev_pass@127.0.0.1:27017/sitedb_dev';
      expect(getBaseTestUri()).toBe('mongodb://test_user:test_pass@127.0.0.1:27017/sitedb_test');

      // Case 2: MONGODB_TEST_URI unset; must default to local test instance, NOT MONGODB_URI dev credentials!
      delete process.env.MONGODB_TEST_URI;
      expect(getBaseTestUri()).toBe('mongodb://127.0.0.1:27017/sitedb_test');
      expect(getBaseTestUri()).not.toContain('dev_user');
      expect(getBaseTestUri()).not.toContain('sitedb_dev');
    } finally {
      if (originalTestUri !== undefined) {
        process.env.MONGODB_TEST_URI = originalTestUri;
      } else {
        delete process.env.MONGODB_TEST_URI;
      }
      if (originalDevUri !== undefined) {
        process.env.MONGODB_URI = originalDevUri;
      } else {
        delete process.env.MONGODB_URI;
      }
    }
  });

  it('buildTestDbUri rejects database names that do not start with sitedb_test_', () => {
    expect(() => {
      buildTestDbUri('mongodb://127.0.0.1:27017/sitedb', 'production_db');
    }).toThrow(/database name must start with 'sitedb_test_'/);

    expect(() => {
      buildTestDbUri('mongodb://127.0.0.1:27017/sitedb', 'sitedb');
    }).toThrow(/database name must start with 'sitedb_test_'/);
  });

  it('buildTestDbUri accurately formats test URI with query params preserved', () => {
    const uri = buildTestDbUri(
      'mongodb://user:pass@localhost:27017/default?authSource=admin&replicaSet=rs0',
      'sitedb_test_abc123',
    );
    expect(uri).toBe(
      'mongodb://user:pass@localhost:27017/sitedb_test_abc123?authSource=admin&replicaSet=rs0',
    );
  });

  it('creates an isolated database starting with sitedb_test_ and drops it cleanly', async () => {
    const handle = await createTestDatabase();
    expect(handle.dbName).toMatch(/^sitedb_test_[a-f0-9]+$/);
    expect(handle.connection.name).toMatch(/^sitedb_test_[a-f0-9]+$/);
    await handle.dropAndClose();
  });
});
