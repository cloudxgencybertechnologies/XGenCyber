import argon2 from 'argon2';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Sources & Citations (Golden Rule 9):
 * 1. RFC 9106 ("Argon2 Memory-Hard Function for Password Hashing and Proof-of-Work Applications") Section 4:
 *    https://www.rfc-editor.org/rfc/rfc9106.html#section-4
 *    Option 2 recommendation: Argon2id with m=64 MiB (65536 KiB), t=3, p=4 for backend servers.
 * 2. OWASP Password Storage Cheat Sheet:
 *    https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#argon2id
 *    Minimum recommendation: Argon2id with m=19 MiB (19456 KiB), t=2, p=1.
 *
 * Benchmark on local machine:
 * - RFC 9106 Option 2 (m=64 MiB, t=3, p=4): ~136 ms
 * - RFC 9106 Option 1 (m=64 MiB, t=1, p=4): ~56 ms
 * - OWASP Minimum (m=19 MiB, t=2, p=1): ~42 ms
 *
 * The stronger RFC 9106 Option 2 parameters are retained as defaults because hash time
 * is in the ideal defensive ~100–300 ms range. Parameters are configurable via env.
 */

export interface Argon2Config {
  memoryCost: number; // in KiB (default 65536 = 64 MiB)
  timeCost: number; // default 3
  parallelism: number; // default 4
  maxConcurrent?: number; // concurrency cap (default 4)
  maxQueueSize?: number; // max pending queue length (default 16)
  queueTimeoutMs?: number; // max wait in queue (default 5000ms)
}

export const defaultArgon2Config: Argon2Config = {
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
  maxConcurrent: 4,
  maxQueueSize: 16,
  queueTimeoutMs: 5000,
};

export class PasswordOverloadError extends Error {
  public readonly statusCode = 503;
  constructor(message = 'Authentication service is busy. Please try again shortly.') {
    super(message);
    this.name = 'PasswordOverloadError';
  }
}

/**
 * Concurrency limiter and queue for Argon2 operations.
 * Binds memory usage to (maxConcurrent * memoryCost) to prevent DoS via memory exhaustion.
 */
export class Argon2Queue {
  private activeCount = 0;
  private queue: Array<{
    task: () => Promise<unknown>;
    resolve: (val: unknown) => void;
    reject: (err: unknown) => void;
    timeoutId: NodeJS.Timeout;
  }> = [];

  constructor(
    private readonly maxConcurrent: number = 4,
    private readonly maxQueueSize: number = 16,
    private readonly queueTimeoutMs: number = 5000,
  ) {}

  public get active(): number {
    return this.activeCount;
  }

  public get pending(): number {
    return this.queue.length;
  }

  public async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.activeCount < this.maxConcurrent) {
      this.activeCount++;
      try {
        return await fn();
      } finally {
        this.activeCount--;
        this.processNext();
      }
    }

    if (this.queue.length >= this.maxQueueSize) {
      throw new PasswordOverloadError('Password hashing queue full. Server overloaded.');
    }

    return new Promise<T>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        const index = this.queue.findIndex((item) => item.timeoutId === timeoutId);
        if (index !== -1) {
          this.queue.splice(index, 1);
          reject(new PasswordOverloadError('Password hashing request timed out in queue.'));
        }
      }, this.queueTimeoutMs);

      this.queue.push({
        task: fn,
        resolve: resolve as (val: unknown) => void,
        reject,
        timeoutId,
      });
    });
  }

  private processNext(): void {
    if (this.activeCount >= this.maxConcurrent || this.queue.length === 0) {
      return;
    }

    const item = this.queue.shift();
    if (!item) return;

    clearTimeout(item.timeoutId);
    this.activeCount++;

    item
      .task()
      .then(item.resolve)
      .catch(item.reject)
      .finally(() => {
        this.activeCount--;
        this.processNext();
      });
  }
}

// Global default queue
export const globalArgon2Queue = new Argon2Queue(4, 16, 5000);

/**
 * Per-IP in-flight concurrency limiter.
 * Caps concurrent Argon2 hashing per client IP to prevent a single IP from
 * monopolizing the global Argon2 queue and causing Denial of Service for other IPs (SEC-002).
 * Sits after the Express IP rate limiter and before the global Argon2 queue.
 */
export class PerIpHashLimiter {
  private activeByIp = new Map<string, number>();
  private ipQueues = new Map<
    string,
    Array<{
      task: () => Promise<unknown>;
      resolve: (val: unknown) => void;
      reject: (err: unknown) => void;
    }>
  >();

  constructor(
    private readonly maxPerIp: number = 1,
    private readonly globalQueue: Argon2Queue = globalArgon2Queue,
  ) {}

  public getActiveCount(ip: string): number {
    return this.activeByIp.get(ip) || 0;
  }

  public getPendingCount(ip: string): number {
    return this.ipQueues.get(ip)?.length || 0;
  }

  public async run<T>(ip: string, fn: () => Promise<T>): Promise<T> {
    const currentActive = this.activeByIp.get(ip) || 0;
    if (currentActive < this.maxPerIp) {
      this.activeByIp.set(ip, currentActive + 1);
      try {
        return await this.globalQueue.run(fn);
      } finally {
        const nextActive = (this.activeByIp.get(ip) || 1) - 1;
        if (nextActive <= 0) {
          this.activeByIp.delete(ip);
        } else {
          this.activeByIp.set(ip, nextActive);
        }
        this.processNext(ip);
      }
    }

    // Per-IP in-flight cap reached: queue for this specific IP
    return new Promise<T>((resolve, reject) => {
      let q = this.ipQueues.get(ip);
      if (!q) {
        q = [];
        this.ipQueues.set(ip, q);
      }
      if (q.length >= 16) {
        return reject(new PasswordOverloadError('Too many concurrent hashing requests from this IP.'));
      }
      q.push({
        task: fn,
        resolve: resolve as (val: unknown) => void,
        reject,
      });
    });
  }

  private processNext(ip: string): void {
    const q = this.ipQueues.get(ip);
    if (!q || q.length === 0) {
      this.ipQueues.delete(ip);
      return;
    }
    const currentActive = this.activeByIp.get(ip) || 0;
    if (currentActive >= this.maxPerIp) {
      return;
    }
    const nextItem = q.shift()!;
    if (q.length === 0) {
      this.ipQueues.delete(ip);
    }
    this.activeByIp.set(ip, currentActive + 1);
    this.globalQueue
      .run(nextItem.task)
      .then(nextItem.resolve)
      .catch(nextItem.reject)
      .finally(() => {
        const nextActive = (this.activeByIp.get(ip) || 1) - 1;
        if (nextActive <= 0) {
          this.activeByIp.delete(ip);
        } else {
          this.activeByIp.set(ip, nextActive);
        }
        this.processNext(ip);
      });
  }
}

export const globalPerIpLimiter = new PerIpHashLimiter(1, globalArgon2Queue);

/**
 * Pre-computed Argon2id digest with standard server parameters (m=64MiB, t=3, p=4)
 * used to equalize CPU execution time on unknown/inactive/unenrolled accounts (SEC-005).
 */
export const DUMMY_ARGON2_HASH =
  '$argon2id$v=19$m=65536,p=4,t=3$1mznPoASsu/1+D9M8Lfjng$Jj68awP2GkxMLaxsCLFDEHTLrDI+YofvFzT0xUfRWP8';

/**
 * Hashes a password using Argon2id with per-IP concurrency isolation and global queue control.
 */
export async function hashPassword(
  password: string,
  config: Argon2Config | undefined,
  ip: string,
  limiter: PerIpHashLimiter = globalPerIpLimiter,
): Promise<string> {
  const effectiveConfig = config ?? defaultArgon2Config;
  return limiter.run(ip, async () => {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: effectiveConfig.memoryCost,
      timeCost: effectiveConfig.timeCost,
      parallelism: effectiveConfig.parallelism,
    });
  });
}

/**
 * Verifies a password against an Argon2 digest under per-IP concurrency isolation.
 */
export async function verifyPassword(
  password: string,
  hash: string,
  ip: string,
  limiter: PerIpHashLimiter = globalPerIpLimiter,
): Promise<boolean> {
  return limiter.run(ip, async () => {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  });
}

/**
 * Checks if a hash requires upgrading to current Argon2 parameter targets.
 * Verified against argon2 library TypeScript declarations:
 * `needsRehash(digest: string, options?: { timeCost?: number; memoryCost?: number; parallelism?: number; version?: number }): boolean`
 */
export function checkNeedsRehash(
  hash: string,
  config: Argon2Config = defaultArgon2Config,
): boolean {
  return argon2.needsRehash(hash, {
    memoryCost: config.memoryCost,
    timeCost: config.timeCost,
    parallelism: config.parallelism,
  });
}

// --- Common Password & Password Policy Checker ---

let commonPasswordsSet: Set<string> | null = null;

export function loadCommonPasswords(): Set<string> {
  if (commonPasswordsSet) {
    return commonPasswordsSet;
  }

  const filePath = path.resolve(__dirname, '../data/common-passwords.txt');
  if (!fs.existsSync(filePath)) {
    throw new Error(`Common passwords list not found at ${filePath}`);
  }

  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim().toLowerCase())
    .filter((line) => line.length > 0);

  commonPasswordsSet = new Set(lines);
  return commonPasswordsSet;
}

export interface PasswordValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates a new password against:
 * 1. Minimum 12 characters, maximum 128 characters
 * 2. 10,000 common password blocklist from SecLists (SEC-002)
 * 3. Does not contain the user email local part (case-insensitive)
 * 4. Does not contain the user's name or name components (case-insensitive)
 */
export function validatePasswordAgainstPolicy(
  password: string,
  userContext?: { email?: string; name?: string },
): PasswordValidationResult {
  if (!password || password.length < 12) {
    return { valid: false, error: 'Password must be at least 12 characters long' };
  }

  if (password.length > 128) {
    return { valid: false, error: 'Password must not exceed 128 characters' };
  }

  const commonSet = loadCommonPasswords();
  if (commonSet.has(password.toLowerCase())) {
    return {
      valid: false,
      error: 'This password is too common and easily guessed. Please choose a more unique password.',
    };
  }

  const lowerPassword = password.toLowerCase();

  if (userContext?.email) {
    const localPart = userContext.email.split('@')[0]?.trim().toLowerCase();
    if (localPart && localPart.length >= 3 && lowerPassword.includes(localPart)) {
      return {
        valid: false,
        error: 'Password must not contain your email username',
      };
    }
  }

  if (userContext?.name) {
    const nameTokens = userContext.name
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter((token) => token.length >= 3);

    for (const token of nameTokens) {
      if (lowerPassword.includes(token)) {
        return {
          valid: false,
          error: 'Password must not contain parts of your name',
        };
      }
    }
  }

  return { valid: true };
}
