import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { E2E_DB_URI, E2E_SECRETS, PORTS, URLS } from './constants.js';

const rootDir = process.cwd();
const serverDist = path.resolve(rootDir, 'apps/api/dist/server.js');

const env: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'test',
  PORT: String(PORTS.API),
  MONGODB_URI: E2E_DB_URI,
  TRUST_PROXY_HOPS: '0',
  RATE_LIMIT_STORE: 'memory',
  SESSION_SECRET: E2E_SECRETS.SESSION_SECRET,
  SESSION_COOKIE_NAME: E2E_SECRETS.SESSION_COOKIE_NAME,
  MFA_ENCRYPTION_KEY: E2E_SECRETS.MFA_ENCRYPTION_KEY,
  RECOVERY_CODE_HMAC_KEY: E2E_SECRETS.RECOVERY_CODE_HMAC_KEY,
  THROTTLE_SALT: E2E_SECRETS.THROTTLE_SALT,
  WEB_ORIGIN: URLS.WEB,
  ADMIN_ORIGIN: URLS.ADMIN,
  TURNSTILE_SECRET_KEY: E2E_SECRETS.TURNSTILE_SECRET_KEY,
  EMAIL_TRANSPORT: 'log',
  EMAIL_PROVIDER_API_KEY: 'resend_test_api_key',
  EMAIL_TIMEOUT_MS: '5000',
  TURNSTILE_TIMEOUT_MS: '5000',
  EMAIL_FROM: 'noreply@example.com',
  LEAD_NOTIFY_TO: 'leads@example.com',
  PRIVACY_POLICY_VERSION: '2026-10-01',
  REVALIDATE_URL: `${URLS.WEB}/api/revalidate`,
  REVALIDATE_SECRET: E2E_SECRETS.REVALIDATE_SECRET,
  IP_HASH_SALT: E2E_SECRETS.IP_HASH_SALT,
  UPLOADS_DIR: path.resolve(rootDir, 'data/uploads'),
  UV_THREADPOOL_SIZE: '16',
  SERVER_KEEP_ALIVE_TIMEOUT: '5000',
  SERVER_HEADERS_TIMEOUT: '31000',
  SERVER_REQUEST_TIMEOUT: '32000',
};

const child: ChildProcess = spawn('node', [serverDist], {
  stdio: 'inherit',
  env,
});

child.on('error', (err) => {
  console.error('[e2e-api] Failed to start API server:', err);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (code !== 0 && code !== null) {
    console.error(`[e2e-api] API server exited with code ${code} / signal ${signal}`);
  }
  process.exit(code ?? 0);
});

const cleanup = () => {
  try {
    if (child.pid) child.kill();
  } catch {
    // ignore
  }
};

process.on('SIGINT', () => {
  cleanup();
  process.exit(0);
});

process.on('SIGTERM', () => {
  cleanup();
  process.exit(0);
});

process.on('exit', cleanup);
