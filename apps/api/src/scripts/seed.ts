import mongoose, { type Model } from 'mongoose';
import {
  ServiceGroup as DefaultServiceGroup,
  Service as DefaultService,
  type IServiceGroup,
  type IService,
} from '../models/index.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { validateEnv } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { ensureAllIndexes } from './createIndexes.js';
import { seedDownloads } from './seedDownloads.js';

export interface SeedGroupDefinition {
  name: string;
  slug: string;
  category: 'security' | 'ai';
  order: number;
}

export interface SeedServiceDefinition {
  title: string;
  slug: string;
  category: 'security' | 'ai';
  groupSlug: string;
  iconKey: string;
  summary: string;
  order: number;
}

export const SEED_GROUPS: SeedGroupDefinition[] = [
  // Security groups (5)
  { name: 'Assess', slug: 'assess', category: 'security', order: 1 },
  { name: 'Attack Simulation', slug: 'attack-simulation', category: 'security', order: 2 },
  { name: 'Respond', slug: 'respond', category: 'security', order: 3 },
  { name: 'Train', slug: 'train', category: 'security', order: 4 },
  { name: 'Products', slug: 'products', category: 'security', order: 5 },
  // AI groups (4)
  { name: 'Automation and Agents', slug: 'automation-and-agents', category: 'ai', order: 1 },
  { name: 'Generative and Voice', slug: 'generative-and-voice', category: 'ai', order: 2 },
  { name: 'Build', slug: 'build', category: 'ai', order: 3 },
  { name: 'Growth', slug: 'growth', category: 'ai', order: 4 },
];

export const SEED_SERVICES: SeedServiceDefinition[] = [
  // Security Services (11)
  {
    title: 'Web Application Penetration Testing',
    slug: 'web-application-penetration-testing',
    category: 'security',
    groupSlug: 'assess',
    iconKey: 'globe',
    summary:
      'Manual and automated testing of web applications to find exploitable weaknesses before attackers do.',
    order: 1,
  },
  {
    title: 'Mobile App Security Testing',
    slug: 'mobile-app-security-testing',
    category: 'security',
    groupSlug: 'assess',
    iconKey: 'smartphone',
    summary:
      'Security testing of Android and iOS apps, their local storage, and the APIs they talk to.',
    order: 2,
  },
  {
    title: 'Cloud Security Assessment',
    slug: 'cloud-security-assessment',
    category: 'security',
    groupSlug: 'assess',
    iconKey: 'cloud',
    summary:
      'Review of cloud accounts and configuration for misconfigurations, excessive permissions, and exposed data.',
    order: 3,
  },
  {
    title: 'Network Security Audit',
    slug: 'network-security-audit',
    category: 'security',
    groupSlug: 'assess',
    iconKey: 'network',
    summary:
      'Review of network design, devices, and exposure to identify gaps in segmentation and access control.',
    order: 4,
  },
  {
    title: 'Vulnerability Assessment',
    slug: 'vulnerability-assessment',
    category: 'security',
    groupSlug: 'assess',
    iconKey: 'scan-search',
    summary:
      'Systematic scanning and review of systems to identify, rank, and report known vulnerabilities.',
    order: 5,
  },
  {
    title: 'Red Team Assessment',
    slug: 'red-team-assessment',
    category: 'security',
    groupSlug: 'attack-simulation',
    iconKey: 'swords',
    summary:
      'Realistic, goal-driven attack simulation to test how well people, process, and technology detect and respond.',
    order: 1,
  },
  {
    title: 'Incident Response',
    slug: 'incident-response',
    category: 'security',
    groupSlug: 'respond',
    iconKey: 'siren',
    summary:
      'Help with containing, investigating, and recovering from a security incident.',
    order: 1,
  },
  {
    title: 'Security Awareness Training',
    slug: 'security-awareness-training',
    category: 'security',
    groupSlug: 'train',
    iconKey: 'graduation-cap',
    summary:
      'Training that helps staff recognise and report common threats such as phishing.',
    order: 1,
  },
  {
    title: 'Corporate Awareness Training',
    slug: 'corporate-awareness-training',
    category: 'security',
    groupSlug: 'train',
    iconKey: 'users',
    summary:
      'Role-based security training programs designed for organisations and teams.',
    order: 2,
  },
  {
    title: 'Cybersecurity Workshops and Sessions',
    slug: 'cybersecurity-workshops',
    category: 'security',
    groupSlug: 'train',
    iconKey: 'presentation',
    summary:
      'Interactive sessions and workshops on cybersecurity topics for teams and events.',
    order: 3,
  },
  {
    title: 'Cybersecurity Tools',
    slug: 'cybersecurity-tools',
    category: 'security',
    groupSlug: 'products',
    iconKey: 'wrench',
    summary:
      'Security tools built or offered by [COMPANY_NAME]. [OWNER TO DEFINE WHAT TOOLS]',
    order: 1,
  },
  // AI Services (7)
  {
    title: 'AI Automation Services',
    slug: 'ai-automation-services',
    category: 'ai',
    groupSlug: 'automation-and-agents',
    iconKey: 'workflow',
    summary:
      'Automating repetitive business processes using AI and integrations.',
    order: 1,
  },
  {
    title: 'AI Agent Development',
    slug: 'ai-agent-development',
    category: 'ai',
    groupSlug: 'automation-and-agents',
    iconKey: 'bot',
    summary:
      'Design and development of AI agents that carry out tasks using tools and company data.',
    order: 2,
  },
  {
    title: 'Generative AI Services',
    slug: 'generative-ai-services',
    category: 'ai',
    groupSlug: 'generative-and-voice',
    iconKey: 'sparkles',
    summary:
      'Adding text, image, and document generation capabilities to products and workflows.',
    order: 1,
  },
  {
    title: 'Voice AI Services',
    slug: 'voice-ai-services',
    category: 'ai',
    groupSlug: 'generative-and-voice',
    iconKey: 'mic',
    summary:
      'Voice assistants and call automation built on speech recognition and synthesis.',
    order: 2,
  },
  {
    title: 'AI-Powered Web Applications',
    slug: 'ai-powered-web-applications',
    category: 'ai',
    groupSlug: 'build',
    iconKey: 'layout-template',
    summary:
      'Web applications with AI features built into the product from the start.',
    order: 1,
  },
  {
    title: 'AI Development Tools',
    slug: 'ai-development-tools',
    category: 'ai',
    groupSlug: 'build',
    iconKey: 'code',
    summary:
      'Tools and setups that help development teams build with AI safely and efficiently.',
    order: 2,
  },
  {
    title: 'AI for Marketing',
    slug: 'ai-for-marketing',
    category: 'ai',
    groupSlug: 'growth',
    iconKey: 'megaphone',
    summary:
      'Using AI to support content, campaigns, and customer engagement.',
    order: 1,
  },
];

export interface SeedResult {
  groupsCount: number;
  servicesCount: number;
}

/**
 * Seeds the database with 9 groups and 18 services.
 * - Resolves group IDs after group upsert
 * - Development: services created as 'published' with overview ['[TO BE WRITTEN BY OWNER]']
 * - Production: services created as 'draft'
 * - Idempotent via $setOnInsert: manual edits survive re-seeding
 */
export async function seedDatabase(options?: {
  isProduction?: boolean;
  ServiceGroupModel?: Model<IServiceGroup>;
  ServiceModel?: Model<IService>;
}): Promise<SeedResult> {
  const isProd = options?.isProduction ?? false;
  const GroupModel = options?.ServiceGroupModel ?? DefaultServiceGroup;
  const ServiceModel = options?.ServiceModel ?? DefaultService;

  // 1. Ensure indexes exist first
  await GroupModel.createIndexes();
  await ServiceModel.createIndexes();

  // 2. Upsert ServiceGroups
  const groupIdMap = new Map<string, mongoose.Types.ObjectId>();

  for (const groupDef of SEED_GROUPS) {
    const doc = await GroupModel.findOneAndUpdate(
      { category: groupDef.category, slug: groupDef.slug },
      { $setOnInsert: groupDef },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    );
    if (!doc) {
      throw new Error(`Failed to upsert group ${groupDef.category}:${groupDef.slug}`);
    }
    groupIdMap.set(`${groupDef.category}:${groupDef.slug}`, doc._id as mongoose.Types.ObjectId);
  }

  // 3. Upsert Services
  for (const serviceDef of SEED_SERVICES) {
    const key = `${serviceDef.category}:${serviceDef.groupSlug}`;
    const groupId = groupIdMap.get(key);
    if (!groupId) {
      throw new Error(`Group not found for service ${serviceDef.slug} with key ${key}`);
    }

    const initialServiceRecord = {
      title: serviceDef.title,
      slug: serviceDef.slug,
      category: serviceDef.category,
      group: groupId,
      summary: serviceDef.summary,
      overview: ['[TO BE WRITTEN BY OWNER]'], // Passes publish validation
      audience: [],
      deliverables: [],
      processSteps: [],
      standards: [],
      faqs: [],
      iconKey: serviceDef.iconKey,
      relatedServices: [],
      order: serviceDef.order,
      status: isProd ? 'draft' : 'published',
      publishedAt: isProd ? null : new Date(),
    };

    // Use $setOnInsert so existing documents and manual edits are preserved
    await ServiceModel.findOneAndUpdate(
      { slug: serviceDef.slug },
      { $setOnInsert: initialServiceRecord },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    );
  }

  const groupsCount = await GroupModel.countDocuments();
  const servicesCount = await ServiceModel.countDocuments();

  return { groupsCount, servicesCount };
}

async function main(): Promise<void> {
  const env = validateEnv();
  const isProduction = env.NODE_ENV === 'production';

  logger.info({ nodeEnv: env.NODE_ENV, isProduction }, 'Starting database seed...');

  try {
    await connectDatabase(env.MONGODB_URI, env.NODE_ENV);
    await ensureAllIndexes();
    const result = await seedDatabase({ isProduction });
    const dlResult = await seedDownloads();
    logger.info(
      result,
      `Database seed complete: ${result.groupsCount} groups, ${result.servicesCount} services, ${dlResult.published}/${dlResult.total} downloads seeded.`,
    );
    await disconnectDatabase();
    process.exit(0);
  } catch (err) {
    logger.fatal({ err }, 'Database seeding failed');
    process.exit(1);
  }
}

// Run if executed directly
if (process.argv[1]?.includes('seed')) {
  void main();
}
