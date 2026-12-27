import readline from 'node:readline';
import type { Model } from 'mongoose';
import { EmailSchema } from '@site/shared';
import {
  User as DefaultUser,
  AuditLog as DefaultAuditLog,
  LoginThrottle as DefaultLoginThrottle,
  type IUser,
  type IAuditLog,
  type ILoginThrottle,
} from '../models/index.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { validateEnv, type Env } from '../config/env.js';
import { computeThrottleKey } from '../services/throttle.js';

export function promptText(rl: readline.Interface, question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
}

export interface UnlockAdminOptions {
  env: Env;
  email?: string;
  UserModel?: Model<IUser>;
  AuditLogModel?: Model<IAuditLog>;
  LoginThrottleModel?: Model<ILoginThrottle>;
  input?: NodeJS.ReadStream;
  output?: NodeJS.WriteStream;
}

export interface UnlockAdminResult {
  userId: string;
  email: string;
  throttlesCleared: number;
}

/**
 * Core unlock admin logic with TTY guard, input validation, and audit entry (SEC-010).
 */
export async function runUnlockAdminCli(options: UnlockAdminOptions): Promise<UnlockAdminResult> {
  const {
    env,
    UserModel = DefaultUser,
    AuditLogModel = DefaultAuditLog,
    LoginThrottleModel = DefaultLoginThrottle,
  } = options;

  const inputStream = options.input ?? (process.stdin as NodeJS.ReadStream);
  const outputStream = options.output ?? (process.stdout as NodeJS.WriteStream);

  // 1. TTY guard: CLI must be run interactively unless explicitly provided in non-interactive test mode
  if (!inputStream.isTTY && !process.env.ALLOW_NON_TTY && !options.email) {
    throw new Error('Interactive terminal required: process.stdin is not a TTY.');
  }

  // 2. Obtain email
  let rawEmail = options.email;
  if (!rawEmail) {
    const rl = readline.createInterface({
      input: inputStream,
      output: outputStream,
    });
    try {
      rawEmail = await promptText(rl, 'Enter administrator email to unlock: ');
    } finally {
      rl.close();
    }
  }

  // 3. Validate email schema
  const parseResult = EmailSchema.safeParse(rawEmail);
  if (!parseResult.success) {
    throw new Error(`Invalid email address: ${parseResult.error.issues[0]?.message ?? 'format error'}`);
  }
  const normalizedEmail = parseResult.data.toLowerCase().trim();

  // 4. Find user
  const user = await UserModel.findOne({ email: normalizedEmail });
  if (!user) {
    throw new Error(`No administrator found with email '${normalizedEmail}'.`);
  }

  // 5. Clear LoginThrottle records
  const emailHmac = computeThrottleKey('email', normalizedEmail, env.THROTTLE_SALT);
  const deleteResult = await LoginThrottleModel.deleteMany({ emailHash: emailHmac });

  // 6. Reset user failure and lockout counters
  user.failedLoginCount = 0;
  user.lockedUntil = null;
  user.failedPasswordReauthCount = 0;
  if (user.mfa) {
    user.mfa.failedAttempts = 0;
    user.mfa.lockedUntil = null;
  }
  await user.save();

  // 7. Write AuditLog entry (SEC-010)
  await AuditLogModel.create({
    actor: null,
    action: 'admin.unlock',
    entityType: 'User',
    entityId: String(user._id),
    changes: [
      { field: 'failedLoginCount', from: user.failedLoginCount, to: 0 },
      { field: 'lockedUntil', to: null },
    ],
    ipHash: 'cli',
    userAgent: 'CLI admin:unlock',
    at: new Date(),
  });

  return {
    userId: String(user._id),
    email: user.email,
    throttlesCleared: deleteResult.deletedCount,
  };
}

async function main(): Promise<void> {
  const env = validateEnv();
  await connectDatabase(env.MONGODB_URI, env.NODE_ENV);

  try {
    const result = await runUnlockAdminCli({ env });
    process.stdout.write(`\n✓ Administrator '${result.email}' has been successfully unlocked.\n`);
    process.stdout.write(`  Cleared ${result.throttlesCleared} throttle records and reset all lock counters.\n`);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`\n✗ Error: ${message}\n`);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

// Entry point execution
const isDirectRun = process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/adminUnlock.ts');
if (isDirectRun) {
  main().catch((err) => {
    process.stderr.write(`Fatal CLI error: ${String(err)}\n`);
    process.exit(1);
  });
}
