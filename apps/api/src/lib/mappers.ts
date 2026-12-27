import type {
  SafeUser,
  PublicServiceCard,
  PublicServiceDetail,
  PublicTeamMember,
  PublicFaq,
  FaqScope,
  IconKey,
  AdminLeadListItem,
  AdminLeadDetail,
  AdminAuditLogItem,
  TeamMember,
  Faq,
  AdminSetting,
  SettingKey,
} from '@site/shared';

// Interface types for raw data input (loose enough to accept Mongoose documents, plain objects, or DTOs)
export interface RawUserDoc {
  _id?: unknown;
  id?: unknown;
  email: string;
  name: string;
  role: 'admin' | 'editor';
  isActive: boolean;
  lastLoginAt?: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  passwordHash?: string;
  mfa?: unknown;
}

export interface RawServiceDoc {
  _id?: unknown;
  id?: unknown;
  title: string;
  slug: string;
  category: 'security' | 'ai';
  group?: unknown;
  summary: string;
  overview?: string[];
  audience?: Array<{ title: string; text: string }>;
  deliverables?: unknown[];
  processSteps?: Array<{ title: string; text: string }>;
  standards?: string[];
  faqs?: Array<{ question: string; answer: string }>;
  iconKey: string | IconKey;
  relatedServices?: unknown[];
  seo?: { title?: string; description?: string };
  benefits?: {
    intro?: string;
    items: Array<{ title: string; description: string }>;
  };
  methodology?: Array<{ name: string; description: string }>;
  whyPartner?: {
    intro?: string;
    reasons: Array<{ title: string; supportingLine?: string }>;
  };
  order: number;
  status?: string;
  publishedAt?: Date | string | null;
  createdBy?: unknown;
  updatedBy?: unknown;
}

export interface RawTeamMemberDoc {
  _id?: unknown;
  id?: unknown;
  name: string;
  roleTitle: string;
  bio: string;
  credentials?: string[];
  initials: string;
  order: number;
  status?: string;
  revision?: number;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface RawFaqDoc {
  _id?: unknown;
  id?: unknown;
  question: string;
  answer: string;
  scope: FaqScope;
  order: number;
  status?: string;
  revision?: number;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface RawLeadNote {
  authorId: unknown;
  text: string;
  at: Date | string;
}

export interface RawLeadDoc {
  _id?: unknown;
  id?: unknown;
  name: string;
  email: string;
  company?: string | null;
  phone?: string | null;
  interestCategory: 'security' | 'ai' | 'both' | 'unsure';
  service?: unknown;
  serviceTitleSnapshot?: string | null;
  message?: string;
  consent?: {
    accepted?: boolean;
    at: Date | string;
    policyVersion: string;
  };
  status: 'new' | 'contacted' | 'qualified' | 'closed' | 'spam';
  notes?: RawLeadNote[];
  source?: {
    page?: string;
  };
  expiresAt: Date | string;
  createdAt: Date | string;
  updatedAt: Date | string;
  revision?: number;
}

export interface RawAuditChange {
  field: string;
  from?: unknown;
  to?: unknown;
}

export interface RawAuditLogDoc {
  _id?: unknown;
  id?: unknown;
  action: string;
  entityType: string;
  entityId?: unknown;
  actor?: unknown;
  changes?: RawAuditChange[];
  at: Date | string;
}

export interface RawSettingDoc {
  key: SettingKey;
  value: unknown;
  revision?: number;
  createdAt: Date | string;
  updatedAt: Date | string;
}

function extractId(doc: { _id?: unknown; id?: unknown }): string {
  if (doc._id) return String(doc._id);
  if (doc.id) return String(doc.id);
  return '';
}

/**
 * Maps user document to SafeUser DTO.
 * Explicitly whitelists allowed public/admin fields without object spreading (SEC-021, SEC-030).
 */
export function toSafeUser(doc: RawUserDoc): SafeUser {
  return {
    id: extractId(doc),
    email: doc.email,
    name: doc.name,
    role: doc.role,
    isActive: doc.isActive,
    lastLoginAt: doc.lastLoginAt ? new Date(doc.lastLoginAt) : null,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
  };
}

/**
 * Maps service document to PublicServiceCard DTO.
 * Strictly omits draft status, createdBy, internal audit fields (SEC-030).
 */
export function toPublicServiceCard(doc: RawServiceDoc): PublicServiceCard {
  const groupObj =
    typeof doc.group === 'object' && doc.group !== null && 'slug' in doc.group && 'name' in doc.group
      ? {
          slug: String((doc.group as { slug: unknown }).slug),
          name: String((doc.group as { name: unknown }).name),
        }
      : { slug: '', name: '' };

  return {
    title: doc.title,
    slug: doc.slug,
    category: doc.category,
    group: groupObj,
    summary: doc.summary,
    iconKey: doc.iconKey as IconKey,
    order: doc.order,
  };
}

/**
 * Maps service document to PublicServiceDetail DTO.
 */
export function toPublicServiceDetail(doc: RawServiceDoc): PublicServiceDetail {
  const groupObj =
    typeof doc.group === 'object' && doc.group !== null && 'slug' in doc.group && 'name' in doc.group
      ? {
          slug: String((doc.group as { slug: unknown }).slug),
          name: String((doc.group as { name: unknown }).name),
        }
      : { slug: '', name: '' };

  return {
    title: doc.title,
    slug: doc.slug,
    category: doc.category,
    group: groupObj,
    summary: doc.summary,
    overview: doc.overview ?? [],
    audience: doc.audience ?? [],
    deliverables: (doc.deliverables ?? []).map((d: unknown) => {
      if (typeof d === 'object' && d !== null && 'title' in d) {
        const item = d as { title?: unknown; description?: unknown };
        return {
          title: String(item.title ?? ''),
          description: item.description ? String(item.description) : '',
        };
      }
      return String(d);
    }),
    processSteps: doc.processSteps ?? [],
    standards: doc.standards ?? [],
    faqs: doc.faqs ?? [],
    iconKey: doc.iconKey as IconKey,
    relatedServices: (doc.relatedServices ?? []).map((s) => toPublicServiceCard(s as RawServiceDoc)),
    seo: doc.seo ? { title: doc.seo.title, description: doc.seo.description } : undefined,
    publishedAt: doc.publishedAt ? new Date(doc.publishedAt) : null,
    benefits: doc.benefits && doc.benefits.items && doc.benefits.items.length > 0
      ? {
          intro: doc.benefits.intro,
          items: doc.benefits.items.map((b) => ({
            title: String(b.title),
            description: String(b.description),
          })),
        }
      : undefined,
    methodology: Array.isArray(doc.methodology) && doc.methodology.length > 0
      ? doc.methodology.map((m) => ({
          name: String(m.name),
          description: String(m.description),
        }))
      : undefined,
    whyPartner: doc.whyPartner && doc.whyPartner.reasons && doc.whyPartner.reasons.length > 0
      ? {
          intro: doc.whyPartner.intro,
          reasons: doc.whyPartner.reasons.map((r) => ({
            title: String(r.title),
            supportingLine: r.supportingLine ? String(r.supportingLine) : undefined,
          })),
        }
      : undefined,
  };
}

/**
 * Maps team member document to PublicTeamMember DTO.
 */
export function toPublicTeamMember(doc: RawTeamMemberDoc): PublicTeamMember {
  return {
    id: extractId(doc),
    name: doc.name,
    roleTitle: doc.roleTitle,
    bio: doc.bio,
    credentials: doc.credentials ?? [],
    initials: doc.initials,
    order: doc.order,
  };
}

/**
 * Maps FAQ document to PublicFaq DTO.
 */
export function toPublicFaq(doc: RawFaqDoc): PublicFaq {
  return {
    id: extractId(doc),
    question: doc.question,
    answer: doc.answer,
    scope: doc.scope,
    order: doc.order,
  };
}

/**
 * Derives team member initials from first Unicode code points of first two words (Decision D3).
 */
export function deriveTeamInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const firstTwo = words.slice(0, 2);
  return firstTwo
    .map((word) => {
      const firstCodePoint = Array.from(word)[0];
      return firstCodePoint ? firstCodePoint.toUpperCase() : '';
    })
    .join('');
}

/**
 * Maps Lead document to AdminLeadListItem DTO.
 * Explicitly whitelists allowed fields, omits ipHash/userAgent/notes text (SEC-030).
 */
export function toAdminLeadListItem(doc: RawLeadDoc): AdminLeadListItem {
  const noteCount = Array.isArray(doc.notes) ? doc.notes.length : 0;
  return {
    id: extractId(doc),
    createdAt: new Date(doc.createdAt),
    name: doc.name,
    email: doc.email,
    company: doc.company ?? null,
    interestCategory: doc.interestCategory,
    serviceTitleSnapshot: doc.serviceTitleSnapshot ?? null,
    status: doc.status,
    revision: doc.revision ?? 0,
    noteCount,
  };
}

/**
 * Maps Lead document to AdminLeadDetail DTO.
 * Omits ipHash and userAgent (SEC-030).
 */
export function toAdminLeadDetail(doc: RawLeadDoc): AdminLeadDetail {
  return {
    id: extractId(doc),
    name: doc.name,
    email: doc.email,
    company: doc.company ?? null,
    phone: doc.phone ?? null,
    interestCategory: doc.interestCategory,
    service: doc.service ? String(doc.service) : null,
    serviceTitleSnapshot: doc.serviceTitleSnapshot ?? null,
    message: doc.message ?? '',
    consent: {
      accepted: true,
      at: new Date(doc.consent?.at ?? doc.createdAt),
      policyVersion: doc.consent?.policyVersion ?? '',
    },
    status: doc.status,
    notes: (doc.notes ?? []).map((n) => ({
      authorId: String(n.authorId),
      text: n.text,
      at: new Date(n.at),
    })),
    source: {
      page: doc.source?.page ?? '',
    },
    expiresAt: new Date(doc.expiresAt),
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    revision: doc.revision ?? 0,
  };
}

/**
 * Maps AuditLog document to AdminAuditLogItem DTO.
 * Strictly omits ipHash and userAgent (SEC-071).
 */
export function toAdminAuditLogItem(doc: RawAuditLogDoc): AdminAuditLogItem {
  return {
    id: extractId(doc),
    action: doc.action,
    entityType: doc.entityType,
    entityId: doc.entityId ? String(doc.entityId) : null,
    actor: doc.actor ? String(doc.actor) : null,
    changes: (doc.changes ?? []).map((c) => ({
      field: c.field,
      from: c.from,
      to: c.to,
    })),
    at: new Date(doc.at),
  };
}

/**
 * Maps TeamMember document to Admin TeamMember DTO.
 */
export function toAdminTeamMember(doc: RawTeamMemberDoc): TeamMember {
  return {
    id: extractId(doc),
    name: doc.name,
    roleTitle: doc.roleTitle,
    bio: doc.bio,
    credentials: doc.credentials ?? [],
    initials: doc.initials,
    order: doc.order,
    status: (doc.status as 'draft' | 'published') ?? 'draft',
    revision: doc.revision ?? 0,
    createdAt: doc.createdAt ? new Date(doc.createdAt) : undefined,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : undefined,
  };
}

/**
 * Maps Faq document to Admin Faq DTO.
 */
export function toAdminFaq(doc: RawFaqDoc): Faq {
  return {
    id: extractId(doc),
    question: doc.question,
    answer: doc.answer,
    scope: doc.scope,
    order: doc.order,
    status: (doc.status as 'draft' | 'published') ?? 'draft',
    revision: doc.revision ?? 0,
    createdAt: doc.createdAt ? new Date(doc.createdAt) : undefined,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : undefined,
  };
}

/**
 * Maps Setting document to AdminSetting DTO.
 */
export function toAdminSetting(doc: RawSettingDoc): AdminSetting {
  return {
    key: doc.key,
    value: doc.value,
    revision: doc.revision ?? 0,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
  };
}

