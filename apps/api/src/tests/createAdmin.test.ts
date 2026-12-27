import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PassThrough } from 'node:stream';
import { createTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { UserSchema, AuditLogSchema, type IUser, type IAuditLog } from '../models/index.js';
import { createAdminUser, promptMaskedPassword } from '../scripts/createAdmin.js';
import { mockTestEnv } from './testEnv.js';
import { verifyPassword } from '../lib/password.js';
import type { Model } from 'mongoose';

describe('Milestone M3 — admin:create CLI Logic & Security Guards (SEC-001, M3 Requirement 2)', () => {
  let dbHandle: TestDatabaseHandle;
  let UserModel: Model<IUser>;
  let AuditLogModel: Model<IAuditLog>;

  beforeAll(async () => {
    dbHandle = await createTestDatabase();
    UserModel = dbHandle.connection.model<IUser>('User', UserSchema);
    AuditLogModel = dbHandle.connection.model<IAuditLog>('AuditLog', AuditLogSchema);
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  it('fails with a clear error if the unique email index does not exist', async () => {
    // UserModel indexes NOT yet created in this collection
    await expect(
      createAdminUser({
        email: 'admin1@company.com',
        name: 'Initial Admin',
        password: 'ValidPassword2026!#Strong',
        env: mockTestEnv,
        UserModel,
        AuditLogModel,
      }),
    ).rejects.toThrow(
      /Database error: Required unique index on User\.email does not exist\. Run 'pnpm db:indexes'/,
    );
  });

  it('creates admin user, hashes with Argon2id, and writes an AuditLog entry when index exists', async () => {
    // Create required indexes
    await UserModel.createIndexes();
    await AuditLogModel.createIndexes();

    const result = await createAdminUser({
      email: 'admin@company.com',
      name: 'Super Admin',
      password: 'ExtremelySecurePassword2026!',
      env: mockTestEnv,
      UserModel,
      AuditLogModel,
    });

    expect(result.email).toBe('admin@company.com');
    expect(result.name).toBe('Super Admin');
    expect(result.userId).toBeDefined();

    // Verify user in database
    const userDoc = await UserModel.findById(result.userId);
    expect(userDoc).toBeDefined();
    expect(userDoc?.email).toBe('admin@company.com');
    expect(userDoc?.role).toBe('admin');
    expect(userDoc?.isActive).toBe(true);
    expect(userDoc?.mfa.enabled).toBe(false);

    // Verify password is Argon2id hash and verifies correctly
    expect(userDoc?.passwordHash.startsWith('$argon2id$')).toBe(true);
    const valid = await verifyPassword('ExtremelySecurePassword2026!', userDoc!.passwordHash, '127.0.0.1');
    expect(valid).toBe(true);

    // Verify AuditLog entry written with CLI actor and 'cli' ipHash (M3.1)
    const auditLogs = await AuditLogModel.find({ entityId: result.userId });
    expect(auditLogs.length).toBe(1);
    expect(auditLogs[0]?.action).toBe('admin.create');
    expect(auditLogs[0]?.entityType).toBe('User');
    expect(auditLogs[0]?.actor).toBeNull(); // CLI actor
    expect(auditLogs[0]?.ipHash).toBe('cli'); // Denotes CLI origin, no fake IP
    expect(auditLogs[0]?.userAgent).toBe('CLI admin:create');
  });

  describe('TTY and Password Masking Protections (M3.1)', () => {
    it('refuses to run promptMaskedPassword if input stream is not a TTY', async () => {
      const nonTtyStream = {
        isTTY: false,
      } as unknown as NodeJS.ReadStream;

      expect(() => {
        promptMaskedPassword('Enter password: ', { input: nonTtyStream });
      }).toThrow(/Interactive terminal required: process.stdin is not a TTY\./);
    });

    it('masks input with asterisks and never echoes the plaintext password to output stream', async () => {
      const passThroughInput = new PassThrough();
      const input = passThroughInput as unknown as NodeJS.ReadStream & {
        isTTY: boolean;
        isRaw: boolean;
        setRawMode: (mode: boolean) => void;
      };
      input.isTTY = true;
      input.isRaw = false;
      input.setRawMode = () => {};

      let capturedOutput = '';
      const output = new PassThrough() as unknown as NodeJS.WriteStream;
      output.write = (chunk: Uint8Array | string): boolean => {
        capturedOutput += chunk.toString();
        return true;
      };

      const promptPromise = promptMaskedPassword('Password: ', {
        input,
        output,
      });

      // Simulate typing secret password and pressing Enter
      passThroughInput.emit('data', 'SecretPass123\n');

      const resolvedPassword = await promptPromise;
      expect(resolvedPassword).toBe('SecretPass123');

      // Crucial assertion: Output contains prompt and asterisks, NEVER the plaintext password!
      expect(capturedOutput).toContain('Password: ');
      expect(capturedOutput).toContain('*************');
      expect(capturedOutput).not.toContain('SecretPass123');
    });
  });

  it('gracefully handles duplicate-key errors when admin email already exists', async () => {
    await expect(
      createAdminUser({
        email: 'admin@company.com', // already created above
        name: 'Duplicate Admin',
        password: 'AnotherValidPassword2026!#',
        env: mockTestEnv,
        UserModel,
        AuditLogModel,
      }),
    ).rejects.toThrow(/Administrator with email 'admin@company\.com' already exists\./);
  });

  it('rejects invalid email formats via EmailSchema', async () => {
    await expect(
      createAdminUser({
        email: 'invalid-email-format',
        name: 'Test Name',
        password: 'ValidPassword2026!#',
        env: mockTestEnv,
        UserModel,
        AuditLogModel,
      }),
    ).rejects.toThrow(/Invalid email address/);
  });

  it('rejects invalid name containing HTML tags or control characters', async () => {
    await expect(
      createAdminUser({
        email: 'newadmin@company.com',
        name: '<script>alert(1)</script>',
        password: 'ValidPassword2026!#',
        env: mockTestEnv,
        UserModel,
        AuditLogModel,
      }),
    ).rejects.toThrow(/Invalid name/);
  });

  it('rejects passwords failing policy (too short, common, or matching username)', async () => {
    // 1. Too short
    await expect(
      createAdminUser({
        email: 'newadmin1@company.com',
        name: 'New Admin',
        password: 'short',
        env: mockTestEnv,
        UserModel,
        AuditLogModel,
      }),
    ).rejects.toThrow(/Password policy violation: Password must be at least 12 characters/);

    // 2. Common password
    await expect(
      createAdminUser({
        email: 'newadmin2@company.com',
        name: 'New Admin',
        password: '123qweasdzxc',
        env: mockTestEnv,
        UserModel,
        AuditLogModel,
      }),
    ).rejects.toThrow(/Password policy violation: This password is too common/);

    // 3. Contains email local part
    await expect(
      createAdminUser({
        email: 'johnsmith@company.com',
        name: 'Jane Doe',
        password: 'Strong_johnsmith_2026!',
        env: mockTestEnv,
        UserModel,
        AuditLogModel,
      }),
    ).rejects.toThrow(/Password policy violation: Password must not contain your email username/);

    // 4. Contains name part
    await expect(
      createAdminUser({
        email: 'unique@company.com',
        name: 'Alexander Hamilton',
        password: 'Strong_Hamilton_2026!',
        env: mockTestEnv,
        UserModel,
        AuditLogModel,
      }),
    ).rejects.toThrow(/Password policy violation: Password must not contain parts of your name/);
  });

  it('enforces production guard: refuses to create subsequent admins via CLI in production mode', async () => {
    const prodEnv = {
      ...mockTestEnv,
      NODE_ENV: 'production' as const,
    };

    // An active admin already exists in the database
    await expect(
      createAdminUser({
        email: 'secondadmin@company.com',
        name: 'Second Admin',
        password: 'ValidPassword2026!#Strong',
        env: prodEnv,
        UserModel,
        AuditLogModel,
      }),
    ).rejects.toThrow(
      /Production guard: An active administrator already exists\. Subsequent administrators must be invited via the admin panel \(SEC-001\)\./,
    );
  });
});
