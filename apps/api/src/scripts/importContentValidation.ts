import { z } from 'zod';
import {
  SettingKeySchema,
  getSettingSchema,
  CreateFaqSchema,
  CreateServiceSchema,
  SlugSchema,
  type SettingKey,
} from '@site/shared';

export const ImportedServiceSchema = z.strictObject({
  slug: SlugSchema,
  overview: CreateServiceSchema.shape.overview.optional(),
  audience: CreateServiceSchema.shape.audience.optional(),
  deliverables: CreateServiceSchema.shape.deliverables.optional(),
  processSteps: CreateServiceSchema.shape.processSteps.optional(),
  standards: CreateServiceSchema.shape.standards.optional(),
  faqs: CreateServiceSchema.shape.faqs.optional(),
  seo: CreateServiceSchema.shape.seo.optional(),
});

export const TopLevelContentSchema = z.strictObject({
  settings: z.record(z.string(), z.unknown()).optional(),
  faqs: z.array(z.unknown()).optional(),
  services: z.array(z.unknown()).optional(),
});

export interface RunImportOptions {
  filePath?: string;
  rawJson?: string;
  apply?: boolean;
  confirmDb?: string;
  overwriteSettings?: string[];
  overwriteServices?: boolean;
}

export interface PlannedAction {
  type: 'setting' | 'faq' | 'service';
  key: string;
  action: 'CREATE' | 'SKIP-exists' | 'OVERWRITE' | 'REPLACE-placeholder' | 'UNKNOWN-slug' | 'SKIP-edited';
  details?: string;
}

export interface RunImportResult {
  success: boolean;
  dryRun: boolean;
  refused?: boolean;
  dbName: string;
  validationErrors?: Array<{ path: string; message: string }>;
  actions: PlannedAction[];
  stats: {
    settingsCreated: number;
    settingsOverwritten: number;
    settingsSkipped: number;
    faqsCreated: number;
    faqsSkipped: number;
    servicesReplaced: number;
    servicesOverwritten: number;
    servicesSkipped: number;
    servicesUnknown: number;
    totalChanges: number;
  };
  revalidatedBatches?: string[][];
  error?: string;
}

function appendZodIssues(basePath: string, issues: z.ZodIssue[], errors: Array<{ path: string; message: string }>): void {
  for (const issue of issues) {
    const keys = 'keys' in issue && Array.isArray((issue as unknown as { keys: string[] }).keys)
      ? (issue as unknown as { keys: string[] }).keys
      : [];
    if (issue.path.length === 0 && keys.length > 0) {
      for (const k of keys) {
        errors.push({ path: basePath ? `${basePath}.${k}` : k, message: issue.message });
      }
    } else {
      const suffix = issue.path
        .map((p) => (typeof p === 'number' ? `[${p}]` : `.${String(p)}`))
        .join('');
      const fullPath = basePath
        ? `${basePath}${suffix.startsWith('.') ? suffix : `.${suffix}`}`
        : suffix.startsWith('.') ? suffix.slice(1) : suffix;
      errors.push({ path: fullPath || 'root', message: issue.message });
    }
  }
}

export function validateContentPayload(data: unknown): {
  valid: boolean;
  errors: Array<{ path: string; message: string }>;
  parsedData?: {
    settings?: Record<SettingKey, unknown>;
    faqs?: Array<z.infer<typeof CreateFaqSchema>>;
    services?: Array<z.infer<typeof ImportedServiceSchema>>;
  };
} {
  const errors: Array<{ path: string; message: string }> = [];
  const topResult = TopLevelContentSchema.safeParse(data);
  if (!topResult.success) {
    appendZodIssues('', topResult.error.issues, errors);
  }

  const validatedSettings: Record<string, unknown> = {};
  const validatedFaqs: Array<z.infer<typeof CreateFaqSchema>> = [];
  const validatedServices: Array<z.infer<typeof ImportedServiceSchema>> = [];

  if (data && typeof data === 'object') {
    const rawObj = data as Record<string, unknown>;
    const settings = rawObj.settings && typeof rawObj.settings === 'object' ? (rawObj.settings as Record<string, unknown>) : undefined;
    const faqs = Array.isArray(rawObj.faqs) ? rawObj.faqs : undefined;
    const services = Array.isArray(rawObj.services) ? rawObj.services : undefined;

    if (settings) {
      for (const [key, val] of Object.entries(settings)) {
        const keyCheck = SettingKeySchema.safeParse(key);
        if (!keyCheck.success) {
          errors.push({ path: `settings.${key}`, message: `Invalid setting key '${key}'` });
          continue;
        }
        const schema = getSettingSchema(key);
        if (!schema) {
          errors.push({ path: `settings.${key}`, message: `No schema defined for setting key '${key}'` });
          continue;
        }
        const valCheck = schema.safeParse(val);
        if (!valCheck.success) {
          appendZodIssues(`settings.${key}`, valCheck.error.issues, errors);
        } else {
          validatedSettings[key] = valCheck.data;
        }
      }
    }

    if (faqs) {
      for (let i = 0; i < faqs.length; i++) {
        const faqCheck = CreateFaqSchema.safeParse(faqs[i]);
        if (!faqCheck.success) {
          appendZodIssues(`faqs[${i}]`, faqCheck.error.issues, errors);
        } else {
          validatedFaqs.push(faqCheck.data);
        }
      }
    }

    if (services) {
      for (let i = 0; i < services.length; i++) {
        const svcCheck = ImportedServiceSchema.safeParse(services[i]);
        if (!svcCheck.success) {
          appendZodIssues(`services[${i}]`, svcCheck.error.issues, errors);
        } else {
          validatedServices.push(svcCheck.data);
        }
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    parsedData: {
      settings: validatedSettings as Record<SettingKey, unknown>,
      faqs: validatedFaqs,
      services: validatedServices,
    },
  };
}
