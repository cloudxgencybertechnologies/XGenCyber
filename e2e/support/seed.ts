import fs from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import {
  E2E_DB_URI,
  E2E_SECRETS,
  SEEDED_ADMIN,
  SEEDED_GROUPS,
  SEEDED_SERVICES,
} from './constants.js';

// Dynamically resolve apps/api dependencies without adding new root packages
const apiRequire = createRequire(resolve(process.cwd(), 'apps/api/src/server.ts'));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mongoose = apiRequire('mongoose') as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const argon2 = apiRequire('argon2') as any;
const models = apiRequire(resolve(process.cwd(), 'apps/api/dist/models/index.js'));
const cryptoLib = apiRequire(resolve(process.cwd(), 'apps/api/dist/lib/crypto.js'));
const mfaLib = apiRequire(resolve(process.cwd(), 'apps/api/dist/lib/mfa.js'));
const otplib = apiRequire('otplib') as {
  generateSync: (options: { secret: string }) => string;
};

const { User, Session, LoginThrottle, Lead, ServiceGroup, Service, RateLimitCounter, Download, Post, NewsItem, Testimonial, GalleryItem } = models;
const { seedDownloads } = apiRequire(resolve(process.cwd(), 'apps/api/dist/scripts/seedDownloads.js'));
const { encryptAes256Gcm } = cryptoLib;
const { hashRecoveryCode } = mfaLib;
const { generateSync } = otplib;

export function getTotpCode(secret: string = SEEDED_ADMIN.totpSecret): string {
  return generateSync({ secret });
}

export async function hashAdminPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
}

export interface SeedResult {
  admin: {
    id: string;
    email: string;
    name: string;
    totpSecret: string;
    recoveryCode: string;
  };
  groups: {
    securityId: string;
    aiId: string;
  };
  services: {
    publishedId: string;
    publishedSlug: string;
    draftId: string;
    draftSlug: string;
  };
}

export async function connectE2eDatabase(): Promise<unknown> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  return mongoose.connect(E2E_DB_URI);
}

export async function disconnectE2eDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export async function seedDatabase(): Promise<SeedResult> {
  // Clear Next.js disk cache between test runs to prevent cross-test cache pollution
  try {
    const fetchCacheDir = resolve(process.cwd(), 'apps/web/.next/cache/fetch-cache');
    if (fs.existsSync(fetchCacheDir)) {
      fs.rmSync(fetchCacheDir, { recursive: true, force: true });
    }
  } catch {
    // safe to ignore
  }

  await connectE2eDatabase();

  // 1. Wipe collections (use raw collection for append-only auditlogs)
  await Promise.all([
    User.deleteMany({}), Session.deleteMany({}), LoginThrottle.deleteMany({}), Lead.deleteMany({}),
    ServiceGroup.deleteMany({}), Service.deleteMany({}), Download.deleteMany({}), Post.deleteMany({}),
    NewsItem.deleteMany({}), Testimonial.deleteMany({}), GalleryItem.deleteMany({}), RateLimitCounter.deleteMany({}),
    mongoose.connection.collection('auditlogs').deleteMany({}).catch(() => {}),
  ]);

  try {
    await mongoose.connection.collection('ratelimitcounters').deleteMany({});
  } catch {
    // Collection might not exist yet; safe to ignore
  }

  // 2. Ensure indexes
  await Promise.all([
    User.createIndexes(), ServiceGroup.createIndexes(), Service.createIndexes(), Lead.createIndexes(),
    Session.createIndexes(), LoginThrottle.createIndexes(), Download.createIndexes(), Post.createIndexes(),
    NewsItem.createIndexes(), Testimonial.createIndexes(), GalleryItem.createIndexes(),
  ]);

  // 3. Seed Enrolled Administrator
  const passwordHash = await hashAdminPassword(SEEDED_ADMIN.password);
  const recoveryCodeHash = hashRecoveryCode(
    SEEDED_ADMIN.recoveryCode,
    E2E_SECRETS.RECOVERY_CODE_HMAC_KEY,
  );

  const adminUser = await User.create({
    email: SEEDED_ADMIN.email,
    name: SEEDED_ADMIN.name,
    passwordHash,
    role: 'admin',
    isActive: true,
    mfa: {
      enabled: true,
      secretEnc: 'placeholder',
      recoveryCodeHashes: [recoveryCodeHash],
      failedAttempts: 0,
      lockedUntil: null,
      lastFailureAt: null,
    },
    failedLoginCount: 0,
    lockedUntil: null,
    failedPasswordReauthCount: 0,
    passwordChangedAt: new Date(),
  });

  adminUser.mfa.secretEnc = encryptAes256Gcm(
    SEEDED_ADMIN.totpSecret,
    E2E_SECRETS.MFA_ENCRYPTION_KEY,
    String(adminUser._id),
  );
  await adminUser.save();

  // 4. Seed Service Groups
  const groupSecurity = await ServiceGroup.create({
    name: SEEDED_GROUPS.security.name,
    slug: SEEDED_GROUPS.security.slug,
    category: SEEDED_GROUPS.security.category,
    order: 0,
    revision: 0,
  });

  const groupAi = await ServiceGroup.create({
    name: SEEDED_GROUPS.ai.name,
    slug: SEEDED_GROUPS.ai.slug,
    category: SEEDED_GROUPS.ai.category,
    order: 1,
    revision: 0,
  });

  // 5. Seed Services (1 Published, 1 Draft with all publish requirements satisfied)
  const publishedService = await Service.create({
    title: SEEDED_SERVICES.published.title,
    slug: SEEDED_SERVICES.published.slug,
    category: SEEDED_SERVICES.published.category,
    group: groupSecurity._id,
    summary: 'Comprehensive offensive security assessment for enterprise cloud architecture.',
    overview: [
      'Our cloud penetration testing evaluates AWS, Azure, and GCP configurations for exploitable vulnerabilities.',
    ],
    audience: [
      {
        title: 'Security Teams',
        text: 'SecOps teams wanting rigorous attack surface analysis and cloud validation.',
      },
    ],
    benefits: {
      intro: 'Proactive cloud security assessment identifying architectural flaws and privilege escalations.',
      items: [
        { title: 'Infrastructure Hardening', description: 'Remediate cloud configuration weaknesses across IAM, storage, and networking layers.' },
        { title: 'Privilege Boundary Validation', description: 'Verify least-privilege enforcement to prevent lateral movement and tenant escalation.' },
      ],
    },
    methodology: [
      { name: 'Reconnaissance & Asset Mapping', description: 'Map external cloud exposure, identity providers, public endpoints, and unauthenticated buckets.' },
      { name: 'Privilege Escalation & Exploitation', description: 'Safely execute proof-of-concept attacks demonstrating impact without disrupting operations.' },
    ],
    whyPartner: {
      intro: 'Our cloud offensive security engineers combine deep practitioner insight with rigorous adversary simulation.',
      reasons: [
        { title: 'Certified Cloud Practitioners', supportingLine: 'Engineers holding multi-cloud and offensive security certifications.' },
        { title: 'Zero Production Disruption', supportingLine: 'Surgical testing methodology with real-time alerting and coordination.' },
      ],
    },
    deliverables: [
      { title: 'Executive Risk Briefing', description: 'High-level business risk synthesis for executive leadership and governance boards.' },
      { title: 'Technical Remediation Matrix', description: 'Step-by-step reproduction steps, severity scorings, and code-level fixes.' },
    ],
    processSteps: [
      { title: 'Reconnaissance', text: 'Identify external perimeter assets.' },
      { title: 'Exploitation', text: 'Attempt privilege escalation and boundary traversal.' },
    ],
    standards: ['OWASP Cloud Top 10', 'CIS Benchmarks'],
    faqs: [
      {
        question: 'Do you require production credentials?',
        answer: 'We evaluate both authenticated and blackbox scenarios based on scope.',
      },
    ],
    iconKey: 'shield-check',
    relatedServices: [],
    order: 0,
    status: 'published',
    revision: 0,
    publishedAt: new Date(),
    createdBy: adminUser._id,
    updatedBy: adminUser._id,
  });

  const draftService = await Service.create({
    title: SEEDED_SERVICES.draft.title,
    slug: SEEDED_SERVICES.draft.slug,
    category: SEEDED_SERVICES.draft.category,
    group: groupAi._id,
    summary: 'Offensive robustness evaluation and prompt injection testing for LLMs and AI pipelines.',
    overview: [
      'Adversarial testing targeting large language model pipelines, guardrails, and agentic workflows.',
    ],
    audience: [
      {
        title: 'AI Engineering Leads',
        text: 'Teams deploying generative AI agents and requiring validation against prompt injection.',
      },
    ],
    deliverables: ['Vulnerability Matrix', 'Jailbreak Mitigation Strategies'],
    processSteps: [
      { title: 'Threat Modeling', text: 'Define adversarial objectives and boundary surfaces.' },
      { title: 'Red Teaming', text: 'Execute automated and manual adversarial payloads.' },
    ],
    standards: ['NIST AI RMF', 'OWASP LLM Top 10'],
    faqs: [
      {
        question: 'What models can you test?',
        answer: 'We test proprietary API models and open-weight models across all major frameworks.',
      },
    ],
    iconKey: 'bot',
    relatedServices: [publishedService._id],
    order: 0,
    status: 'draft',
    revision: 0,
    publishedAt: null,
    createdBy: adminUser._id,
    updatedBy: adminUser._id,
  });

  // 6. Seed Downloads (10 catalog entries, 3 published with files in UPLOADS_DIR)
  await seedDownloads();

  return {
    admin: {
      id: String(adminUser._id),
      email: adminUser.email,
      name: adminUser.name,
      totpSecret: SEEDED_ADMIN.totpSecret,
      recoveryCode: SEEDED_ADMIN.recoveryCode,
    },
    groups: {
      securityId: String(groupSecurity._id),
      aiId: String(groupAi._id),
    },
    services: {
      publishedId: String(publishedService._id),
      publishedSlug: publishedService.slug,
      draftId: String(draftService._id),
      draftSlug: draftService.slug,
    },
  };
}

// Support running directly via CLI
if (process.argv[1]?.includes('seed')) {
  seedDatabase()
    .then((result) => {
      console.log('Seed completed successfully:', JSON.stringify(result, null, 2));
      return disconnectE2eDatabase();
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
