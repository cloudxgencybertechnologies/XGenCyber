import readline from 'node:readline';
import crypto from 'node:crypto';
import type { Model } from 'mongoose';
import { EmailSchema } from '@site/shared';
import {
  User as DefaultUser,
  AuditLog as DefaultAuditLog,
  type IUser,
  type IAuditLog,
} from '../models/index.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { validateEnv, type Env } from '../config/env.js';

export function promptText(rl: readline.Interface, question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
}

export interface ReissueEnrollmentOptions {
  email: string;
  env: Env;
  UserModel?: Model<IUser>;
  AuditLogModel?: Model<IAuditLog>;
}

export interface ReissueEnrollmentResult {
  userId: string;
  email: string;
  enrollmentToken: string;
}

export async function reissueEnrollmentToken(
  options: ReissueEnrollmentOptions,
): Promise<ReissueEnrollmentResult> {
  const { email, UserModel = DefaultUser, AuditLogModel = DefaultAuditLog } = options;

  const emailParse = EmailSchema.safeParse(email);
  if (!emailParse.success) {
    throw new Error('Invalid email address format.');
  }
  const normalizedEmail = emailParse.data;

  const user = await UserModel.findOne({ email: normalizedEmail });
  if (!user) {
    throw new Error(`Administrator with email '${normalizedEmail}' not found.`);
  }

  if (user.mfa?.enabled) {
    throw new Error(
      `Administrator account '${normalizedEmail}' already has MFA enrolled. Use an active admin session to reset MFA.`,
    );
  }

  const enrollmentToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(enrollmentToken).digest('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  user.enrollment = {
    tokenHash,
    expiresAt,
    attempts: 0,
  };
  await user.save();

  // Audit log entry for CLI reissue
  await AuditLogModel.create({
    actor: null,
    action: 'admin.reissue_enrollment',
    entityType: 'User',
    entityId: String(user._id),
    changes: [
      { field: 'enrollment.tokenHash', to: '[REDACTED]' },
      { field: 'enrollment.expiresAt', to: expiresAt.toISOString() },
    ],
    ipHash: 'cli',
    userAgent: 'CLI admin:reissue-enrollment',
    at: new Date(),
  });

  return {
    userId: String(user._id),
    email: user.email,
    enrollmentToken,
  };
}

async function main(): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    process.stderr.write('Error: admin:reissue-enrollment must be run interactively in a TTY terminal to prevent token leakage.\n');
    process.exit(1);
  }

  const env = validateEnv();

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    process.stdout.write('\n--- Reissue MFA Enrollment Token ---\n\n');
    const email = await promptText(rl, 'Enter administrator email: ');
    rl.close();

    await connectDatabase(env.MONGODB_URI, env.NODE_ENV);

    const result = await reissueEnrollmentToken({
      email,
      env,
    });

    process.stdout.write(`\nSuccessfully reissued enrollment token for ${result.email}\n`);
    process.stdout.write('\n================================================================\n');
    process.stdout.write('NEW MFA ENROLLMENT TOKEN (VALID FOR 1 HOUR):\n');
    process.stdout.write(`${result.enrollmentToken}\n`);
    process.stdout.write('================================================================\n');
    process.stdout.write('NOTICE: This token is displayed ONCE. Store it securely.\n');
    process.stdout.write('Use this token to complete initial MFA enrollment.\n\n');

    await disconnectDatabase();
    process.exit(0);
  } catch (err: unknown) {
    rl.close();
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`\nFailed to reissue enrollment token: ${message}\n`);
    await disconnectDatabase().catch(() => {});
    process.exit(1);
  }
}

if (process.argv[1]?.includes('reissueEnrollment')) {
  void main();
}
