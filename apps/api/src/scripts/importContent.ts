import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import mongoose from 'mongoose';
import { type SettingKey } from '@site/shared';
import { Setting, Faq, Service } from '../models/index.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { validateEnv } from '../config/env.js';
import { logAuditEvent } from '../services/audit.js';
import { createRevalidationClient, type RevalidationClient } from '../services/revalidate.js';
import { logger } from '../lib/logger.js';
import {
  validateContentPayload,
  type RunImportOptions,
  type PlannedAction,
  type RunImportResult,
} from './importContentValidation.js';

export {
  validateContentPayload,
  ImportedServiceSchema,
  TopLevelContentSchema,
  type RunImportOptions,
  type PlannedAction,
  type RunImportResult,
} from './importContentValidation.js';

function createEmptyStats() {
  return {
    settingsCreated: 0, settingsOverwritten: 0, settingsSkipped: 0,
    faqsCreated: 0, faqsSkipped: 0,
    servicesReplaced: 0, servicesOverwritten: 0, servicesSkipped: 0, servicesUnknown: 0,
    totalChanges: 0,
  };
}

export async function runContentImport(
  options: RunImportOptions,
  deps?: {
    connection?: mongoose.Connection;
    revalidationClient?: RevalidationClient;
    logOutput?: (msg: string) => void;
  },
): Promise<RunImportResult> {
  const log = deps?.logOutput ?? console.log;
  let rawText = options.rawJson;
  if (!rawText && options.filePath) {
    let targetPath = options.filePath;
    if (!fs.existsSync(targetPath)) {
      const rootRelative = path.resolve(process.cwd(), '..', '..', targetPath);
      if (fs.existsSync(rootRelative)) {
        targetPath = rootRelative;
      }
    }
    if (!fs.existsSync(targetPath)) {
      log(`[ERROR] File not found: ${options.filePath}`);
      return { success: false, dryRun: !options.apply, dbName: '', error: `File not found: ${options.filePath}`, actions: [], stats: createEmptyStats() };
    }
    rawText = fs.readFileSync(targetPath, 'utf8');
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText || '{}');
  } catch (err) {
    log(`[ERROR] Invalid JSON syntax: ${String(err)}`);
    return { success: false, dryRun: !options.apply, dbName: '', error: `Invalid JSON syntax: ${String(err)}`, actions: [], stats: createEmptyStats() };
  }

  const valResult = validateContentPayload(parsedJson);
  if (!valResult.valid || !valResult.parsedData) {
    log(`[ERROR] Content validation failed with ${valResult.errors.length} error(s):`);
    for (const err of valResult.errors) log(`  - ${err.path}: ${err.message}`);
    return { success: false, dryRun: !options.apply, dbName: '', validationErrors: valResult.errors, actions: [], stats: createEmptyStats() };
  }

  const { settings = {}, faqs = [], services = [] } = valResult.parsedData;
  const conn = deps?.connection ?? mongoose.connection;
  const dbName = conn.name || '';
  log(`Connected database: ${dbName}`);

  const isApply = Boolean(options.apply);
  if (isApply && (!options.confirmDb || options.confirmDb !== dbName)) {
    log(`Refusing to write: --apply requires --confirm-db "${dbName}" (received: ${options.confirmDb ? `"${options.confirmDb}"` : 'none'})`);
    return { success: false, dryRun: false, refused: true, dbName, actions: [], stats: createEmptyStats() };
  }

  const overwriteSettings = new Set(options.overwriteSettings ?? []);
  const overwriteServices = Boolean(options.overwriteServices);
  const actions: PlannedAction[] = [];

  for (const key of Object.keys(settings) as SettingKey[]) {
    const existing = await Setting.findOne({ key });
    if (!existing) actions.push({ type: 'setting', key, action: 'CREATE' });
    else if (overwriteSettings.has(key)) actions.push({ type: 'setting', key, action: 'OVERWRITE' });
    else actions.push({ type: 'setting', key, action: 'SKIP-exists' });
  }

  for (const faq of faqs) {
    const existing = await Faq.findOne({ scope: faq.scope, question: faq.question });
    actions.push({ type: 'faq', key: `[${faq.scope}] ${faq.question}`, action: existing ? 'SKIP-exists' : 'CREATE' });
  }

  for (const svc of services) {
    const existing = await Service.findOne({ slug: svc.slug });
    if (!existing) actions.push({ type: 'service', key: svc.slug, action: 'UNKNOWN-slug' });
    else if (existing.overview?.length === 1 && existing.overview[0] === '[TO BE WRITTEN BY OWNER]') {
      actions.push({ type: 'service', key: svc.slug, action: 'REPLACE-placeholder' });
    } else if (overwriteServices) actions.push({ type: 'service', key: svc.slug, action: 'OVERWRITE' });
    else actions.push({ type: 'service', key: svc.slug, action: 'SKIP-edited' });
  }

  log(`\nPlanned actions for database '${dbName}' (${isApply ? 'APPLY' : 'DRY RUN'}):`);
  for (const act of actions) log(`  [${act.type.toUpperCase()}] ${act.key} -> ${act.action}`);

  const stats = createEmptyStats();
  for (const act of actions) {
    if (act.type === 'setting') {
      if (act.action === 'CREATE') stats.settingsCreated++;
      else if (act.action === 'OVERWRITE') stats.settingsOverwritten++;
      else stats.settingsSkipped++;
    } else if (act.type === 'faq') {
      if (act.action === 'CREATE') stats.faqsCreated++;
      else stats.faqsSkipped++;
    } else if (act.type === 'service') {
      if (act.action === 'REPLACE-placeholder') stats.servicesReplaced++;
      else if (act.action === 'OVERWRITE') stats.servicesOverwritten++;
      else if (act.action === 'UNKNOWN-slug') stats.servicesUnknown++;
      else stats.servicesSkipped++;
    }
  }
  stats.totalChanges = stats.settingsCreated + stats.settingsOverwritten + stats.faqsCreated + stats.servicesReplaced + stats.servicesOverwritten;

  if (!isApply) {
    log(`\nDry run completed. Total changes to apply: ${stats.totalChanges}`);
    return { success: true, dryRun: true, dbName, actions, stats };
  }

  // APPLY WRITES
  const changedServiceSlugs: string[] = [];
  for (const act of actions) {
    if (act.type === 'setting') {
      const key = act.key as SettingKey;
      const val = (settings as Record<SettingKey, Record<string, unknown> | unknown[]>)[key];
      if (act.action === 'CREATE') await Setting.create({ key, value: val, revision: 0 });
      else if (act.action === 'OVERWRITE') await Setting.updateOne({ key }, { $set: { value: val }, $inc: { revision: 1 } });
    } else if (act.type === 'faq' && act.action === 'CREATE') {
      const matchedFaq = faqs.find((f) => `[${f.scope}] ${f.question}` === act.key);
      if (matchedFaq) await Faq.create({ ...matchedFaq, status: 'published', revision: 0 });
    } else if (act.type === 'service' && (act.action === 'REPLACE-placeholder' || act.action === 'OVERWRITE')) {
      const matchedSvc = services.find((s) => s.slug === act.key);
      if (matchedSvc) {
        const updatePayload: Record<string, unknown> = {};
        if (matchedSvc.overview !== undefined) updatePayload.overview = matchedSvc.overview;
        if (matchedSvc.audience !== undefined) updatePayload.audience = matchedSvc.audience;
        if (matchedSvc.deliverables !== undefined) updatePayload.deliverables = matchedSvc.deliverables;
        if (matchedSvc.processSteps !== undefined) updatePayload.processSteps = matchedSvc.processSteps;
        if (matchedSvc.standards !== undefined) updatePayload.standards = matchedSvc.standards;
        if (matchedSvc.faqs !== undefined) updatePayload.faqs = matchedSvc.faqs;
        if (matchedSvc.seo !== undefined) updatePayload.seo = matchedSvc.seo;
        await Service.updateOne({ slug: matchedSvc.slug }, { $set: updatePayload, $inc: { revision: 1 } });
        changedServiceSlugs.push(matchedSvc.slug);
      }
    }
  }

  log(`\nExecution complete: ${stats.totalChanges} changes applied.`);
  if (stats.totalChanges === 0) {
    log('0 changes');
    return { success: true, dryRun: false, dbName, actions, stats };
  }

  await logAuditEvent({
    actor: null,
    action: 'content.import',
    entityType: 'System',
    entityId: 'site-content',
    changes: [{ field: 'totalChanges', to: stats.totalChanges }],
    ipHash: 'cli:localhost',
    userAgent: 'cli/importContent',
  });

  const revalidateBatches: string[][] = [];
  const revalClient = deps?.revalidationClient;
  const hasEnvReval = Boolean(process.env.REVALIDATE_URL && process.env.REVALIDATE_SECRET);

  if (revalClient || hasEnvReval) {
    const client = revalClient ?? createRevalidationClient(validateEnv());
    const basePaths = ['/', '/company', '/contact', '/services'];
    await client.revalidate(basePaths);
    revalidateBatches.push(basePaths);

    const servicePaths = changedServiceSlugs.map((s) => `/services/${s}`);
    for (let i = 0; i < servicePaths.length; i += 10) {
      const batch = servicePaths.slice(i, i + 10);
      await client.revalidate(batch);
      revalidateBatches.push(batch);
    }
    log(`Triggered revalidation for ${revalidateBatches.length} batch(es).`);
  } else {
    log('Restart the web app or wait up to 1 hour for the cache');
  }

  return { success: true, dryRun: false, dbName, actions, stats, revalidatedBatches: revalidateBatches };
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      file: { type: 'string' },
      apply: { type: 'boolean', default: false },
      'confirm-db': { type: 'string' },
      'overwrite-settings': { type: 'string' },
      'overwrite-services': { type: 'boolean', default: false },
    },
    strict: false,
  });

  const filePath = values.file as string | undefined;
  if (!filePath) {
    console.error('Missing required argument: --file <path>');
    process.exit(1);
  }

  const env = validateEnv();
  try {
    await connectDatabase(env.MONGODB_URI, env.NODE_ENV);
    const result = await runContentImport({
      filePath,
      apply: values.apply as boolean,
      confirmDb: values['confirm-db'] as string | undefined,
      overwriteSettings: values['overwrite-settings'] ? (values['overwrite-settings'] as string).split(',') : undefined,
      overwriteServices: values['overwrite-services'] as boolean,
    });
    await disconnectDatabase();
    process.exit(result.success ? 0 : 1);
  } catch (err) {
    logger.fatal({ err }, 'Import process failed');
    process.exit(1);
  }
}

if (process.argv[1]?.includes('importContent')) {
  void main();
}
