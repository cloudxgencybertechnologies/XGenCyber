import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestDatabase, type TestDatabaseHandle } from './testDb.js';
import {
  UserSchema,
  ServiceGroupSchema,
  ServiceSchema,
  LeadSchema,
  SettingSchema,
  AuditLogSchema,
  SessionSchema,
  LoginThrottleSchema,
  RateLimitCounterSchema,
} from '../models/index.js';

describe('Milestone M3 & M4 — Database Index Verification (docs/DATA_MODEL.md)', () => {
  let dbHandle: TestDatabaseHandle;

  beforeAll(async () => {
    dbHandle = await createTestDatabase();

    const conn = dbHandle.connection;
    const UserModel = conn.model('User', UserSchema);
    const ServiceGroupModel = conn.model('ServiceGroup', ServiceGroupSchema);
    const ServiceModel = conn.model('Service', ServiceSchema);
    const LeadModel = conn.model('Lead', LeadSchema);
    const SettingModel = conn.model('Setting', SettingSchema);
    const AuditLogModel = conn.model('AuditLog', AuditLogSchema);
    const SessionModel = conn.model('Session', SessionSchema);
    const LoginThrottleModel = conn.model('LoginThrottle', LoginThrottleSchema);
    const RateLimitCounterModel = conn.model('RateLimitCounter', RateLimitCounterSchema);

    // Call createIndexes on all models
    await UserModel.createIndexes();
    await ServiceGroupModel.createIndexes();
    await ServiceModel.createIndexes();
    await LeadModel.createIndexes();
    await SettingModel.createIndexes();
    await AuditLogModel.createIndexes();
    await SessionModel.createIndexes();
    await LoginThrottleModel.createIndexes();
    await RateLimitCounterModel.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  it('User collection has unique email index and sparse invite.tokenHash index', async () => {
    const conn = dbHandle.connection;
    const indexes = await conn.collection('users').indexes();

    const emailIndex = indexes.find((idx) => idx.key.email === 1);
    expect(emailIndex).toBeDefined();
    expect(emailIndex?.unique).toBe(true);

    const inviteTokenIndex = indexes.find((idx) => idx.key['invite.tokenHash'] === 1);
    expect(inviteTokenIndex).toBeDefined();
    expect(inviteTokenIndex?.sparse).toBe(true);

    const enrollmentTokenIndex = indexes.find((idx) => idx.key['enrollment.tokenHash'] === 1);
    expect(enrollmentTokenIndex).toBeDefined();
    expect(enrollmentTokenIndex?.sparse).toBe(true);
  });

  it('ServiceGroup collection has compound unique index on (category, slug)', async () => {
    const conn = dbHandle.connection;
    const indexes = await conn.collection('servicegroups').indexes();

    const compoundIndex = indexes.find(
      (idx) => idx.key.category === 1 && idx.key.slug === 1,
    );
    expect(compoundIndex).toBeDefined();
    expect(compoundIndex?.unique).toBe(true);
  });

  it('Service collection has unique slug, compound (category, group, order), and status indexes', async () => {
    const conn = dbHandle.connection;
    const indexes = await conn.collection('services').indexes();

    const slugIndex = indexes.find((idx) => idx.key.slug === 1);
    expect(slugIndex).toBeDefined();
    expect(slugIndex?.unique).toBe(true);

    const compoundCategoryGroupOrder = indexes.find(
      (idx) => idx.key.category === 1 && idx.key.group === 1 && idx.key.order === 1,
    );
    expect(compoundCategoryGroupOrder).toBeDefined();

    const statusIndex = indexes.find((idx) => idx.key.status === 1);
    expect(statusIndex).toBeDefined();
  });

  it('Lead collection has compound (status, createdAt desc), email, and TTL index on expiresAt', async () => {
    const conn = dbHandle.connection;
    const indexes = await conn.collection('leads').indexes();

    const statusCreatedIndex = indexes.find(
      (idx) => idx.key.status === 1 && idx.key.createdAt === -1,
    );
    expect(statusCreatedIndex).toBeDefined();

    const emailIndex = indexes.find((idx) => idx.key.email === 1);
    expect(emailIndex).toBeDefined();

    const ttlIndex = indexes.find((idx) => idx.key.expiresAt === 1);
    expect(ttlIndex).toBeDefined();
    expect(ttlIndex?.expireAfterSeconds).toBe(0);

    const createdAtDescIndex = indexes.find(
      (idx) => idx.key.createdAt === -1 && Object.keys(idx.key).length === 1,
    );
    expect(createdAtDescIndex).toBeDefined();
  });

  it('Setting collection has unique index on key', async () => {
    const conn = dbHandle.connection;
    const indexes = await conn.collection('settings').indexes();

    const keyIndex = indexes.find((idx) => idx.key.key === 1);
    expect(keyIndex).toBeDefined();
    expect(keyIndex?.unique).toBe(true);
  });

  it('AuditLog collection has (at desc), compound (entityType, entityId), (entityType, at desc), and (actor, at desc) indexes', async () => {
    const conn = dbHandle.connection;
    const indexes = await conn.collection('auditlogs').indexes();

    const atDescIndex = indexes.find((idx) => idx.key.at === -1 && Object.keys(idx.key).length === 1);
    expect(atDescIndex).toBeDefined();

    const compoundEntityIndex = indexes.find(
      (idx) => idx.key.entityType === 1 && idx.key.entityId === 1,
    );
    expect(compoundEntityIndex).toBeDefined();

    const entityTypeAtIndex = indexes.find(
      (idx) => idx.key.entityType === 1 && idx.key.at === -1,
    );
    expect(entityTypeAtIndex).toBeDefined();

    const actorAtIndex = indexes.find(
      (idx) => idx.key.actor === 1 && idx.key.at === -1,
    );
    expect(actorAtIndex).toBeDefined();
  });

  it('Session collection has unique sessionIdHash, unique publicId, compound (userId, stage), and TTL expiresAt indexes', async () => {
    const conn = dbHandle.connection;
    const indexes = await conn.collection('sessions').indexes();

    const sessionHashIndex = indexes.find((idx) => idx.key.sessionIdHash === 1);
    expect(sessionHashIndex).toBeDefined();
    expect(sessionHashIndex?.unique).toBe(true);

    const publicIdIndex = indexes.find((idx) => idx.key.publicId === 1);
    expect(publicIdIndex).toBeDefined();
    expect(publicIdIndex?.unique).toBe(true);

    const userStageIndex = indexes.find(
      (idx) => idx.key.userId === 1 && idx.key.stage === 1,
    );
    expect(userStageIndex).toBeDefined();

    const ttlIndex = indexes.find((idx) => idx.key.expiresAt === 1);
    expect(ttlIndex).toBeDefined();
    expect(ttlIndex?.expireAfterSeconds).toBe(0);
  });

  it('LoginThrottle collection has unique key and TTL expiresAt indexes', async () => {
    const conn = dbHandle.connection;
    const indexes = await conn.collection('loginthrottles').indexes();

    const keyIndex = indexes.find((idx) => idx.key.key === 1);
    expect(keyIndex).toBeDefined();
    expect(keyIndex?.unique).toBe(true);

    const ttlIndex = indexes.find((idx) => idx.key.expiresAt === 1);
    expect(ttlIndex).toBeDefined();
    expect(ttlIndex?.expireAfterSeconds).toBe(0);
  });

  it('RateLimitCounter collection has unique key and TTL expiresAt indexes', async () => {
    const conn = dbHandle.connection;
    const indexes = await conn.collection('ratelimitcounters').indexes();

    const keyIndex = indexes.find((idx) => idx.key.key === 1);
    expect(keyIndex).toBeDefined();
    expect(keyIndex?.unique).toBe(true);

    const ttlIndex = indexes.find((idx) => idx.key.expiresAt === 1);
    expect(ttlIndex).toBeDefined();
    expect(ttlIndex?.expireAfterSeconds).toBe(0);
  });
});
