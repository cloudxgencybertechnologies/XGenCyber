import {
  User,
  ServiceGroup,
  Service,
  Lead,
  TeamMember,
  Faq,
  Setting,
  AuditLog,
  Session,
  LoginThrottle,
  RateLimitCounter,
  Download,
  Post,
} from '../models/index.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { validateEnv } from '../config/env.js';
import { logger } from '../lib/logger.js';

export interface IndexableModel {
  createIndexes: () => Promise<unknown>;
}

export const allModels: IndexableModel[] = [
  User,
  ServiceGroup,
  Service,
  Lead,
  TeamMember,
  Faq,
  Setting,
  AuditLog,
  Session,
  LoginThrottle,
  RateLimitCounter,
  Download,
  Post,
];

/**
 * Ensures all collection indexes defined in Mongoose schemas are created.
 * Uses model.createIndexes() rather than syncIndexes() to prevent accidental index drops (M3 Requirement 10).
 */
export async function ensureAllIndexes(models: IndexableModel[] = allModels): Promise<void> {
  for (const model of models) {
    await model.createIndexes();
  }
}

async function main(): Promise<void> {
  const env = validateEnv();
  logger.info({ nodeEnv: env.NODE_ENV }, 'Running db:indexes migration using createIndexes...');

  try {
    await connectDatabase(env.MONGODB_URI, env.NODE_ENV);
    await ensureAllIndexes();
    logger.info('All collection indexes created successfully.');
    await disconnectDatabase();
    process.exit(0);
  } catch (err) {
    logger.fatal({ err }, 'Failed to create collection indexes');
    process.exit(1);
  }
}

// Run if called as CLI script
if (process.argv[1]?.includes('createIndexes')) {
  void main();
}
