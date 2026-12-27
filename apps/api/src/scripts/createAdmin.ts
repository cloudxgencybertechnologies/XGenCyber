import readline from 'node:readline';
import crypto from 'node:crypto';
import type { Model } from 'mongoose';
import { EmailSchema, createPlainTextSchema } from '@site/shared';
import {
  User as DefaultUser,
  AuditLog as DefaultAuditLog,
  type IUser,
  type IAuditLog,
} from '../models/index.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { validateEnv, type Env } from '../config/env.js';
import { hashPassword, validatePasswordAgainstPolicy } from '../lib/password.js';

export const NameSchema = createPlainTextSchema({ min: 1, max: 80 });

/**
 * Prompts for text input on a TTY stream.
 */
export function promptText(rl: readline.Interface, question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
}

/**
 * Prompts for masked password input on a TTY stream (M3 Requirement 2).
 * Implemented using raw mode on process.stdin:
 * - Does not echo plaintext characters
 * - Echoes '*' for each character entered
 * - Supports Backspace visual erasure ('\b \b')
 * - Handles Ctrl+C (SIGINT) cleanly
 */
export interface PromptMaskedOptions {
  input?: NodeJS.ReadStream;
  output?: NodeJS.WriteStream;
}

export function promptMaskedPassword(
  promptMessage: string,
  options?: PromptMaskedOptions,
): Promise<string> {
  const inputStream = options?.input ?? (process.stdin as NodeJS.ReadStream);
  const outputStream = options?.output ?? (process.stdout as NodeJS.WriteStream);

  if (!inputStream.isTTY) {
    throw new Error('Interactive terminal required: process.stdin is not a TTY.');
  }

  return new Promise((resolve) => {
    outputStream.write(promptMessage);
    let password = '';

    const isRaw = inputStream.isRaw ?? false;
    if (typeof inputStream.setRawMode === 'function') {
      inputStream.setRawMode(true);
    }
    inputStream.resume();
    inputStream.setEncoding('utf8');

    const onData = (chunk: string | Buffer): void => {
      const str = chunk.toString();
      for (const char of str) {
        if (char === '\r' || char === '\n') {
          // Finished entering password
          if (typeof inputStream.setRawMode === 'function') {
            inputStream.setRawMode(isRaw);
          }
          inputStream.removeListener('data', onData);
          inputStream.pause();
          outputStream.write('\n');
          resolve(password);
          return;
        } else if (char === '\u0003') {
          // Ctrl+C
          if (typeof inputStream.setRawMode === 'function') {
            inputStream.setRawMode(isRaw);
          }
          inputStream.removeListener('data', onData);
          outputStream.write('\n');
          process.exit(130);
        } else if (char === '\b' || char === '\x7f') {
          // Backspace
          if (password.length > 0) {
            password = password.slice(0, -1);
            outputStream.write('\b \b');
          }
        } else if (char >= ' ') {
          // Printable character
          password += char;
          outputStream.write('*');
        }
      }
    };

    inputStream.on('data', onData);
  });
}

export interface CreateAdminParams {
  email: string;
  name: string;
  password: string;
  env: Env;
  UserModel?: Model<IUser>;
  AuditLogModel?: Model<IAuditLog>;
}

export interface CreateAdminResult {
  userId: string;
  email: string;
  name: string;
  enrollmentToken: string;
}

/**
 * Core admin creation logic.
 * Enforces email index existence, validates credentials, checks production guards,
 * hashes with Argon2id, writes audit log, and handles duplicate keys.
 */
export async function createAdminUser(params: CreateAdminParams): Promise<CreateAdminResult> {
  const { email, name, password, env } = params;
  const UserModel = params.UserModel ?? DefaultUser;
  const AuditLogModel = params.AuditLogModel ?? DefaultAuditLog;

  // 1. Production guard using validated env value (not raw process.env)
  if (env.NODE_ENV === 'production') {
    const existingActiveAdmin = await UserModel.countDocuments({
      role: 'admin',
      isActive: true,
    });
    if (existingActiveAdmin > 0) {
      throw new Error(
        'Production guard: An active administrator already exists. Subsequent administrators must be invited via the admin panel (SEC-001).',
      );
    }
  }

  // 2. Validate email using EmailSchema
  const emailParsed = EmailSchema.safeParse(email);
  if (!emailParsed.success) {
    throw new Error(`Invalid email address: ${emailParsed.error.issues[0]?.message}`);
  }
  const normalizedEmail = emailParsed.data;

  // 3. Validate name using plain text schema
  const nameParsed = NameSchema.safeParse(name);
  if (!nameParsed.success) {
    throw new Error(`Invalid name: ${nameParsed.error.issues[0]?.message}`);
  }
  const validatedName = nameParsed.data;

  // 4. Validate password against policy:
  // - NewPasswordSchema (12-128 chars)
  // - SecLists 10k common password blocklist
  // - Email local part exclusion
  // - Name exclusion
  const passwordCheck = validatePasswordAgainstPolicy(password, {
    email: normalizedEmail,
    name: validatedName,
  });
  if (!passwordCheck.valid) {
    throw new Error(`Password policy violation: ${passwordCheck.error}`);
  }

  // 5. Ensure unique email index exists on User collection before insertion
  let hasEmailUnique: boolean;
  try {
    const indexes = await UserModel.collection.indexes();
    hasEmailUnique = indexes.some(
      (idx) => (idx.key as Record<string, number>).email === 1 && idx.unique === true,
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number; codeName?: string; message?: string };
    if (
      mongoErr?.code === 26 ||
      mongoErr?.codeName === 'NamespaceNotFound' ||
      mongoErr?.message?.includes('ns does not exist')
    ) {
      hasEmailUnique = false;
    } else {
      throw err;
    }
  }

  if (!hasEmailUnique) {
    throw new Error(
      "Database error: Required unique index on User.email does not exist. Run 'pnpm db:indexes' before creating an administrator.",
    );
  }

  // 6. Hash password with Argon2id
  const passwordHash = await hashPassword(
    password,
    {
      memoryCost: env.ARGON2_MEMORY_COST,
      timeCost: env.ARGON2_TIME_COST,
      parallelism: env.ARGON2_PARALLELISM,
    },
    'cli',
  );

  // 7. Generate 256-bit one-time MFA enrollment token (SEC-001, SEC-003)
  const enrollmentToken = crypto.randomBytes(32).toString('base64url');
  const enrollmentTokenHash = crypto.createHash('sha256').update(enrollmentToken).digest('hex');
  const enrollmentExpiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  // 8. Insert user and handle duplicate-key errors
  let createdUser;
  try {
    createdUser = await UserModel.create({
      email: normalizedEmail,
      name: validatedName,
      passwordHash,
      role: 'admin',
      isActive: true,
      mfa: {
        enabled: false,
        secretEnc: null,
        recoveryCodeHashes: [],
      },
      enrollment: {
        tokenHash: enrollmentTokenHash,
        expiresAt: enrollmentExpiresAt,
        attempts: 0,
      },
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: null,
      passwordChangedAt: new Date(),
    });
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      throw new Error(`Administrator with email '${normalizedEmail}' already exists.`, {
        cause: err,
      });
    }
    throw err;
  }

  // 9. Write AuditLog entry (SEC-070)
  // Record audit actor as CLI actor rather than a fake network IP (M3.1)
  await AuditLogModel.create({
    actor: null, // CLI invocation has no authenticated user session
    action: 'admin.create',
    entityType: 'User',
    entityId: String(createdUser._id),
    changes: [
      { field: 'email', to: createdUser.email },
      { field: 'role', to: createdUser.role },
      { field: 'name', to: createdUser.name },
    ],
    ipHash: 'cli', // Denotes CLI origin, avoiding fake IP entries
    userAgent: 'CLI admin:create',
    at: new Date(),
  });

  return {
    userId: String(createdUser._id),
    email: createdUser.email,
    name: createdUser.name,
    enrollmentToken,
  };
}

async function main(): Promise<void> {
  // Refuse to run if stdin or stdout is not a TTY
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    process.stderr.write('Error: admin:create must be run interactively in a TTY terminal to prevent token leakage.\n');
    process.exit(1);
  }

  const env = validateEnv();

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    process.stdout.write('=== Create Initial Administrator Account (SEC-001) ===\n');
    const email = await promptText(rl, 'Enter administrator email: ');
    const name = await promptText(rl, 'Enter administrator name: ');

    rl.close(); // Close readline before masked raw input

    const password = await promptMaskedPassword('Enter password (min 12 chars): ');
    const confirmPassword = await promptMaskedPassword('Confirm password: ');

    if (password !== confirmPassword) {
      process.stderr.write('Error: Passwords do not match.\n');
      process.exit(1);
    }

    await connectDatabase(env.MONGODB_URI, env.NODE_ENV);

    const result = await createAdminUser({
      email,
      name,
      password,
      env,
    });

    process.stdout.write(`\nSuccessfully created administrator account: ${result.email} (${result.name})\n`);
    process.stdout.write('\n================================================================\n');
    process.stdout.write('ONE-TIME MFA ENROLLMENT TOKEN (VALID FOR 1 HOUR):\n');
    process.stdout.write(`${result.enrollmentToken}\n`);
    process.stdout.write('================================================================\n');
    process.stdout.write('NOTICE: This token is displayed ONCE. Store it securely.\n');
    process.stdout.write('Use this token to complete initial MFA enrollment.\n\n');

    await disconnectDatabase();
    process.exit(0);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`\nFailed to create administrator: ${message}\n`);
    await disconnectDatabase().catch(() => {});
    process.exit(1);
  }
}

// Run CLI when invoked directly
if (process.argv[1]?.includes('createAdmin')) {
  void main();
}
