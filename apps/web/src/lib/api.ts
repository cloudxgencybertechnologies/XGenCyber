import {
  z,
  SettingSchemaMap,
  PublicServiceCardSchema,
  PublicServiceGroupSchema,
  PublicFaqSchema,
  PublicServiceDetailSchema,
  PublicTeamMemberSchema,
  SlugSchema,
  type PublicServiceCard,
  type PublicServiceGroup,
  type PublicFaq,
  type PublicServiceDetail,
  type PublicTeamMember,
  type SettingKey,
  type FaqScope,
  type SiteSocialSetting,
} from '@site/shared';
import { webEnv } from '../config/env';
import { logApiWarn } from './log';
import {
  FALLBACK_HOME_HERO,
  FALLBACK_HOME_TRUST_ITEMS,
  FALLBACK_HOME_ENGAGEMENT,
  FALLBACK_GROUPS,
  FALLBACK_SERVICES,
  FALLBACK_FAQS,
  FALLBACK_TEAM,
  FALLBACK_COMPANY_STORY,
  FALLBACK_SITE_CONTACT,
} from './fallbacks';

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: 'not_found' | 'unavailable' };

function getBaseUrl(): string {
  return process.env['API_INTERNAL_URL'] || webEnv.API_INTERNAL_URL;
}

/**
 * Fetch wrapper with 5-second timeout, Next.js cache tags, and schema validation.
 * Sanitizes all errors to prevent secret leakage or stack trace exposure.
 */
export async function fetchFromApi<T>(
  endpoint: string,
  schema: z.ZodType<T>,
  tags: string[],
): Promise<ApiResult<T>> {
  try {
    const url = `${getBaseUrl()}${endpoint}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      next: {
        revalidate: 3600,
        tags,
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      logApiWarn(endpoint, `HTTP_${response.status}`);
      if (response.status === 404) {
        return { ok: false, reason: 'not_found' };
      }
      return { ok: false, reason: 'unavailable' };
    }

    let json: { data?: unknown };
    try {
      json = (await response.json()) as { data?: unknown };
    } catch {
      logApiWarn(endpoint, 'InvalidJson');
      return { ok: false, reason: 'unavailable' };
    }

    const parsed = schema.safeParse(json.data);
    if (!parsed.success) {
      logApiWarn(endpoint, 'SchemaValidationError');
      return { ok: false, reason: 'unavailable' };
    }

    return { ok: true, data: parsed.data };
  } catch (err: unknown) {
    const errorName = err instanceof Error ? err.name : 'UnknownError';
    logApiWarn(endpoint, errorName);
    return { ok: false, reason: 'unavailable' };
  }
}

/**
 * GET /api/v1/public/settings
 */
export async function getPublicSettings(): Promise<
  ApiResult<Record<string, unknown>>
> {
  const result = await fetchFromApi(
    '/api/v1/public/settings',
    z.record(z.string(), z.unknown()),
    ['public-settings'],
  );
  return result;
}

/**
 * Helper to get validated setting with fallback.
 */
export async function getPublicSettingWithFallback<K extends SettingKey>(
  key: K,
  fallback: z.infer<(typeof SettingSchemaMap)[K]>,
): Promise<z.infer<(typeof SettingSchemaMap)[K]>> {
  const settingsRes = await getPublicSettings();
  if (!settingsRes.ok || !settingsRes.data[key]) {
    return fallback;
  }
  const schema = SettingSchemaMap[key];
  const parsed = schema.safeParse(settingsRes.data[key]);
  if (!parsed.success) {
    return fallback;
  }
  return parsed.data as z.infer<(typeof SettingSchemaMap)[K]>;
}

/**
 * Helper for Home settings specifically
 */
export async function getHomeSettings() {
  const hero = await getPublicSettingWithFallback('home.hero', FALLBACK_HOME_HERO);
  const trustItems = await getPublicSettingWithFallback(
    'home.trustItems',
    FALLBACK_HOME_TRUST_ITEMS,
  );
  const engagement = await getPublicSettingWithFallback(
    'home.engagement',
    FALLBACK_HOME_ENGAGEMENT,
  );
  return { hero, trustItems, engagement };
}

/**
 * Helper to fetch site.social setting from public settings API
 */
export async function getSiteSocialSetting(): Promise<SiteSocialSetting | undefined> {
  const settingsRes = await getPublicSettings();
  if (!settingsRes.ok || !settingsRes.data['site.social']) {
    return undefined;
  }
  const parsed = SettingSchemaMap['site.social'].safeParse(settingsRes.data['site.social']);
  return parsed.success ? parsed.data : undefined;
}

/**
 * GET /api/v1/public/services
 */
export async function getPublicServices(
  category?: 'security' | 'ai',
): Promise<ApiResult<PublicServiceCard[]>> {
  const endpoint = category
    ? `/api/v1/public/services?category=${category}`
    : '/api/v1/public/services';
  return fetchFromApi(
    endpoint,
    z.array(PublicServiceCardSchema),
    ['public-services'],
  );
}

export type FallbackAwareServices = PublicServiceCard[] & {
  isFallback?: boolean;
  source?: 'api' | 'fallback';
};

export async function getPublicServicesWithFallback(
  category?: 'security' | 'ai',
): Promise<FallbackAwareServices> {
  const res = await getPublicServices(category);
  if (!res.ok) {
    const list = (category
      ? FALLBACK_SERVICES.filter((s) => s.category === category)
      : FALLBACK_SERVICES).slice();
    const fallbackData = list as FallbackAwareServices;
    fallbackData.isFallback = true;
    fallbackData.source = 'fallback';
    return fallbackData;
  }
  const realData = res.data.slice() as FallbackAwareServices;
  realData.isFallback = false;
  realData.source = 'api';
  return realData;
}

/**
 * GET /api/v1/public/groups
 */
export async function getPublicGroups(): Promise<
  ApiResult<PublicServiceGroup[]>
> {
  return fetchFromApi(
    '/api/v1/public/groups',
    z.array(PublicServiceGroupSchema),
    ['public-groups'],
  );
}

export async function getPublicGroupsWithFallback(): Promise<
  PublicServiceGroup[]
> {
  const res = await getPublicGroups();
  if (!res.ok) {
    return FALLBACK_GROUPS;
  }
  return res.data;
}

/**
 * GET /api/v1/public/faqs?scope=
 */
export async function getPublicFaqs(
  scope: FaqScope = 'home',
): Promise<ApiResult<PublicFaq[]>> {
  return fetchFromApi(
    `/api/v1/public/faqs?scope=${scope}`,
    z.array(PublicFaqSchema),
    ['public-faqs'],
  );
}

export async function getPublicFaqsWithFallback(
  scope: FaqScope = 'home',
): Promise<PublicFaq[]> {
  const res = await getPublicFaqs(scope);
  if (!res.ok) {
    return FALLBACK_FAQS.filter((f) => f.scope === scope);
  }
  return res.data;
}

/**
 * GET /api/v1/public/services/:slug
 */
export async function getPublicServiceDetail(
  slug: string,
): Promise<ApiResult<PublicServiceDetail>> {
  if (!slug || slug.length > 100 || slug !== slug.toLowerCase()) {
    return { ok: false, reason: 'not_found' };
  }
  const parsed = SlugSchema.safeParse(slug);
  if (!parsed.success) {
    return { ok: false, reason: 'not_found' };
  }
  const safeSlug = encodeURIComponent(parsed.data);
  return fetchFromApi(
    `/api/v1/public/services/${safeSlug}`,
    PublicServiceDetailSchema,
    ['public-services'],
  );
}

/**
 * Helper for Company settings specifically
 */
export async function getCompanySettings() {
  const story = await getPublicSettingWithFallback('company.story', FALLBACK_COMPANY_STORY);
  const social = await getSiteSocialSetting();
  return { story, social };
}

/**
 * Helper for Contact settings specifically
 */
export async function getContactSettings() {
  const contact = await getPublicSettingWithFallback('site.contact', FALLBACK_SITE_CONTACT);
  const social = await getSiteSocialSetting();
  return { contact, social };
}

/**
 * GET /api/v1/public/team
 */
export async function getPublicTeam(): Promise<ApiResult<PublicTeamMember[]>> {
  return fetchFromApi(
    '/api/v1/public/team',
    z.array(PublicTeamMemberSchema),
    ['public-team'],
  );
}

export async function getPublicTeamWithFallback(): Promise<PublicTeamMember[]> {
  const res = await getPublicTeam();
  if (!res.ok) {
    return FALLBACK_TEAM;
  }
  return res.data;
}
