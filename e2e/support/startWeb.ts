import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { E2E_SECRETS, PORTS, URLS } from './constants.js';

const rootDir = process.cwd();
const req = createRequire(import.meta.url);
const nextBin = req.resolve('next/dist/bin/next', {
  paths: [path.resolve(rootDir, 'apps/web')],
});

const env: NodeJS.ProcessEnv = {
  ...process.env,
  PORT: String(PORTS.WEB),
  NODE_ENV: 'production',
  NEXT_PUBLIC_SITE_URL: `https://localhost:${PORTS.WEB}`,
  NEXT_PUBLIC_API_URL: URLS.API,
  API_INTERNAL_URL: URLS.API,
  REVALIDATE_SECRET: E2E_SECRETS.REVALIDATE_SECRET,
  SECURITY_CONTACT_EMAIL: 'security@security-e2e.internal',
  PRIVACY_POLICY_VERSION: '2026-10-01',
  RELEASE_BUILD: '0',
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: E2E_SECRETS.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
};

const child: ChildProcess = spawn('node', [nextBin, 'start', 'apps/web', '-p', String(PORTS.WEB)], {
  stdio: 'inherit',
  env,
});

child.on('error', (err) => {
  console.error('[e2e-web] Failed to start Web server:', err);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (code !== 0 && code !== null) {
    console.error(`[e2e-web] Web server exited with code ${code} / signal ${signal}`);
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
