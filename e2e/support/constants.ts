export const PORTS = {
  API: 4000,
  WEB: 3000,
  ADMIN: 5173,
} as const;

export const URLS = {
  API: `http://localhost:${PORTS.API}`,
  WEB: `http://localhost:${PORTS.WEB}`,
  ADMIN: `http://localhost:${PORTS.ADMIN}`,
  API_IP: `http://127.0.0.1:${PORTS.API}`,
  WEB_IP: `http://127.0.0.1:${PORTS.WEB}`,
  ADMIN_IP: `http://127.0.0.1:${PORTS.ADMIN}`,
} as const;

export const E2E_DB_URI = 'mongodb://127.0.0.1:27017/sitedb_e2e';

export const E2E_SECRETS = {
  SESSION_SECRET: 'dev-session-secret-must-be-at-least-32-chars-long',
  SESSION_COOKIE_NAME: 'sid',
  MFA_ENCRYPTION_KEY: 'MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=',
  RECOVERY_CODE_HMAC_KEY: 'MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=',
  THROTTLE_SALT: 'dev-throttle-salt-at-least-32-characters-long',
  IP_HASH_SALT: 'dev-ip-hash-salt-32-character-secret',
  REVALIDATE_SECRET: 'production_revalidate_secret_key_32chars_minimum',
  TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
} as const;

export const SEEDED_ADMIN = {
  email: 'admin_e2e@example.com',
  name: 'E2E Administrator',
  password: 'ValidPassword2026!#E2E',
  totpSecret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
  recoveryCode: 'ABCD-EFGH-JKMN-PQRS',
} as const;

export const SEEDED_GROUPS = {
  security: {
    name: 'Security Assessments',
    slug: 'security-assessments',
    category: 'security' as const,
  },
  ai: {
    name: 'AI Engineering',
    slug: 'ai-engineering',
    category: 'ai' as const,
  },
} as const;

export const SEEDED_SERVICES = {
  published: {
    title: 'Cloud Penetration Testing',
    slug: 'cloud-penetration-testing',
    category: 'security' as const,
  },
  draft: {
    title: 'AI Model Red Teaming',
    slug: 'ai-model-red-teaming',
    category: 'ai' as const,
  },
} as const;
