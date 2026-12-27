import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { AuditLogSchema, type IAuditLog } from '../models/AuditLog.js';
import type { Model } from 'mongoose';

describe('Milestone M3 — AuditLog Immutability & Append-Only Guards (SEC-070, M3 Requirement 6)', () => {
  let dbHandle: TestDatabaseHandle;
  let AuditLogModel: Model<IAuditLog>;

  beforeAll(async () => {
    dbHandle = await createTestDatabase();
    AuditLogModel = dbHandle.connection.model<IAuditLog>('AuditLog', AuditLogSchema);
    await AuditLogModel.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  async function createSampleLog() {
    return AuditLogModel.create({
      action: 'service.create',
      entityType: 'Service',
      entityId: 'service-123',
      changes: [{ field: 'status', from: 'draft', to: 'published' }],
      ipHash: 'test-ip-hash-32-chars-long-value',
      userAgent: 'Mozilla/5.0 Test Suite',
      at: new Date(),
    });
  }

  it('allows creating new audit records via create()', async () => {
    const doc = await createSampleLog();
    expect(doc._id).toBeDefined();
    expect(doc.action).toBe('service.create');
  });

  it('blocks save() on existing / non-new documents', async () => {
    const doc = await createSampleLog();
    doc.action = 'service.tampered';
    await expect(doc.save()).rejects.toThrow(
      /AuditLog is append-only: updates to existing records are forbidden/,
    );
  });

  it('blocks updateOne operations', async () => {
    const doc = await createSampleLog();
    await expect(
      AuditLogModel.updateOne({ _id: doc._id }, { $set: { action: 'tampered' } }),
    ).rejects.toThrow(/AuditLog is append-only: update and replace operations are forbidden/);
  });

  it('blocks updateMany operations', async () => {
    await expect(
      AuditLogModel.updateMany({}, { $set: { action: 'tampered' } }),
    ).rejects.toThrow(/AuditLog is append-only: update and replace operations are forbidden/);
  });

  it('blocks findOneAndUpdate operations', async () => {
    const doc = await createSampleLog();
    await expect(
      AuditLogModel.findOneAndUpdate({ _id: doc._id }, { $set: { action: 'tampered' } }),
    ).rejects.toThrow(/AuditLog is append-only: update and replace operations are forbidden/);
  });

  it('blocks replaceOne operations', async () => {
    const doc = await createSampleLog();
    await expect(
      AuditLogModel.replaceOne(
        { _id: doc._id },
        {
          action: 'replaced',
          entityType: 'Service',
          ipHash: 'hash',
          userAgent: 'agent',
          at: new Date(),
        },
      ),
    ).rejects.toThrow(/AuditLog is append-only: update and replace operations are forbidden/);
  });

  it('blocks findOneAndReplace operations', async () => {
    const doc = await createSampleLog();
    await expect(
      AuditLogModel.findOneAndReplace(
        { _id: doc._id },
        {
          action: 'replaced',
          entityType: 'Service',
          ipHash: 'hash',
          userAgent: 'agent',
          at: new Date(),
        },
      ),
    ).rejects.toThrow(/AuditLog is append-only: update and replace operations are forbidden/);
  });

  it('blocks deleteOne operations', async () => {
    const doc = await createSampleLog();
    await expect(AuditLogModel.deleteOne({ _id: doc._id })).rejects.toThrow(
      /AuditLog is append-only: delete operations are forbidden/,
    );
  });

  it('blocks deleteMany operations', async () => {
    await expect(AuditLogModel.deleteMany({})).rejects.toThrow(
      /AuditLog is append-only: delete operations are forbidden/,
    );
  });

  it('blocks findOneAndDelete operations', async () => {
    const doc = await createSampleLog();
    await expect(AuditLogModel.findOneAndDelete({ _id: doc._id })).rejects.toThrow(
      /AuditLog is append-only: delete operations are forbidden/,
    );
  });

  it('blocks bulkWrite operations', async () => {
    await expect(
      AuditLogModel.bulkWrite([
        {
          insertOne: {
            document: {
              action: 'bulk',
              entityType: 'Service',
              ipHash: 'hash',
              userAgent: 'agent',
              at: new Date(),
            },
          },
        },
      ]),
    ).rejects.toThrow(/AuditLog is append-only: bulkWrite operations are forbidden/);
  });
});
