import {
  CreateServiceSchema,
  UpdateServiceSchema,
  type CreateService,
  type UpdateService,
  type IconKey,
  type Category,
} from '@site/shared';
import type { AdminServiceDetail } from '../api/client.js';

export interface RepeatableTextItem {
  _clientId: string;
  text: string;
}

export interface RepeatableTitleTextItem {
  _clientId: string;
  title: string;
  text: string;
}

export interface RepeatableFaqItem {
  _clientId: string;
  question: string;
  answer: string;
}

export interface RepeatableBenefitItem {
  _clientId: string;
  title: string;
  description: string;
}

export interface RepeatableMethodologyStep {
  _clientId: string;
  name: string;
  description: string;
}

export interface RepeatableWhyPartnerReason {
  _clientId: string;
  title: string;
  supportingLine: string;
}

export interface RepeatableDeliverableItem {
  _clientId: string;
  title?: string;
  description?: string;
  text?: string;
}

export interface ServiceFormData {
  title: string;
  slug: string;
  category: Category;
  group: string;
  iconKey: IconKey;
  summary: string;
  overview: RepeatableTextItem[];
  benefitsIntro: string;
  benefits: RepeatableBenefitItem[];
  methodology: RepeatableMethodologyStep[];
  whyPartnerIntro: string;
  whyPartnerReasons: RepeatableWhyPartnerReason[];
  deliverables: RepeatableDeliverableItem[];
  audience: RepeatableTitleTextItem[];
  processSteps: RepeatableTitleTextItem[];
  standards: RepeatableTextItem[];
  faqs: RepeatableFaqItem[];
  relatedServices: string[];
  order: number;
  seoTitle: string;
  seoDescription: string;
}

let nextClientId = 1;
export function generateClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `client-${Date.now()}-${nextClientId++}`;
}

export function generateSlugFromTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function createDefaultFormData(category: Category = 'security'): ServiceFormData {
  return {
    title: '',
    slug: '',
    category,
    group: '',
    iconKey: 'globe',
    summary: '',
    overview: [{ _clientId: generateClientId(), text: '' }],
    benefitsIntro: '',
    benefits: [],
    methodology: [],
    whyPartnerIntro: '',
    whyPartnerReasons: [],
    deliverables: [],
    audience: [],
    processSteps: [],
    standards: [],
    faqs: [],
    relatedServices: [],
    order: 0,
    seoTitle: '',
    seoDescription: '',
  };
}

export function serviceDetailToFormData(detail: AdminServiceDetail): ServiceFormData {
  return {
    title: detail.title,
    slug: detail.slug,
    category: detail.category,
    group: detail.group,
    iconKey: detail.iconKey,
    summary: detail.summary,
    overview:
      detail.overview && detail.overview.length > 0
        ? detail.overview.map((text) => ({ _clientId: generateClientId(), text }))
        : [{ _clientId: generateClientId(), text: '' }],
    benefitsIntro: detail.benefits?.intro || '',
    benefits: (detail.benefits?.items || []).map((b) => ({
      _clientId: generateClientId(),
      title: b.title,
      description: b.description,
    })),
    methodology: (detail.methodology || []).map((m) => ({
      _clientId: generateClientId(),
      name: m.name,
      description: m.description,
    })),
    whyPartnerIntro: detail.whyPartner?.intro || '',
    whyPartnerReasons: (detail.whyPartner?.reasons || []).map((r) => ({
      _clientId: generateClientId(),
      title: r.title,
      supportingLine: r.supportingLine || '',
    })),
    deliverables: (detail.deliverables || []).map((d: unknown) => {
      if (typeof d === 'object' && d !== null && 'title' in d) {
        const item = d as { title?: unknown; description?: unknown };
        return {
          _clientId: generateClientId(),
          title: String(item.title ?? ''),
          description: item.description ? String(item.description) : '',
          text: String(item.title ?? ''),
        };
      }
      return {
        _clientId: generateClientId(),
        title: String(d),
        description: '',
        text: String(d),
      };
    }),
    audience: (detail.audience || []).map((item) => ({
      _clientId: generateClientId(),
      title: item.title,
      text: item.text,
    })),
    processSteps: (detail.processSteps || []).map((step) => ({
      _clientId: generateClientId(),
      title: step.title,
      text: step.text,
    })),
    standards: (detail.standards || []).map((text) => ({
      _clientId: generateClientId(),
      text,
    })),
    faqs: (detail.faqs || []).map((faq) => ({
      _clientId: generateClientId(),
      question: faq.question,
      answer: faq.answer,
    })),
    relatedServices: detail.relatedServices || [],
    order: detail.order ?? 0,
    seoTitle: detail.seo?.title || '',
    seoDescription: detail.seo?.description || '',
  };
}

function mapDeliverablesToPayload(items: RepeatableDeliverableItem[]): Array<string | { title: string; description?: string }> {
  return items.map((d) => {
    const title = (d.title || d.text || '').trim();
    const desc = d.description ? d.description.trim() : '';
    if (desc) {
      return { title, description: desc };
    }
    return title;
  });
}

function applyStructuredSections(payload: { benefits?: unknown; methodology?: unknown; whyPartner?: unknown; seo?: unknown }, data: ServiceFormData): void {
  if (data.benefits.length > 0 || data.benefitsIntro.trim()) {
    payload.benefits = { intro: data.benefitsIntro.trim() || undefined, items: data.benefits.map((b) => ({ title: b.title.trim(), description: b.description.trim() })) };
  }
  if (data.methodology.length > 0) {
    payload.methodology = data.methodology.map((m) => ({ name: m.name.trim(), description: m.description.trim() }));
  }
  if (data.whyPartnerReasons.length > 0 || data.whyPartnerIntro.trim()) {
    payload.whyPartner = { intro: data.whyPartnerIntro.trim() || undefined, reasons: data.whyPartnerReasons.map((r) => ({ title: r.title.trim(), supportingLine: r.supportingLine.trim() || undefined })) };
  }
  const seoTitle = data.seoTitle.trim();
  const seoDesc = data.seoDescription.trim();
  if (seoTitle || seoDesc) {
    payload.seo = { title: seoTitle || undefined, description: seoDesc || undefined };
  }
}

function buildBasePayload(data: ServiceFormData) {
  const payload: Record<string, unknown> = {
    title: data.title.trim(),
    slug: data.slug.trim(),
    group: data.group.trim(),
    summary: data.summary.trim(),
    overview: data.overview.map((o) => o.text.trim()),
    audience: data.audience.map((a) => ({ title: a.title.trim(), text: a.text.trim() })),
    deliverables: mapDeliverablesToPayload(data.deliverables),
    processSteps: data.processSteps.map((p) => ({ title: p.title.trim(), text: p.text.trim() })),
    standards: data.standards.map((s) => s.text.trim()),
    faqs: data.faqs.map((f) => ({ question: f.question.trim(), answer: f.answer.trim() })),
    iconKey: data.iconKey,
    relatedServices: data.relatedServices,
    order: Number(data.order) || 0,
  };
  applyStructuredSections(payload, data);
  return payload;
}

export function formDataToCreatePayload(data: ServiceFormData): CreateService {
  return { ...buildBasePayload(data), category: data.category } as unknown as CreateService;
}

export function formDataToUpdatePayload(data: ServiceFormData): UpdateService {
  return buildBasePayload(data) as unknown as UpdateService;
}

export function getFieldTargetId(fieldPath: string): string {
  return `field-${fieldPath.replace(/\./g, '-')}`;
}

export interface ValidationSummaryItem {
  field: string;
  message: string;
  targetId: string;
}

export interface ValidationResult {
  isValid: boolean;
  fieldErrors: Record<string, string>;
  errorSummary: ValidationSummaryItem[];
}

export function validateServiceFormData(data: ServiceFormData, mode: 'create' | 'edit'): ValidationResult {
  const payload = mode === 'create' ? formDataToCreatePayload(data) : formDataToUpdatePayload(data);
  const schema = mode === 'create' ? CreateServiceSchema : UpdateServiceSchema;
  const parseResult = schema.safeParse(payload);

  if (parseResult.success) {
    return { isValid: true, fieldErrors: {}, errorSummary: [] };
  }

  const fieldErrors: Record<string, string> = {};
  const errorSummary: ValidationSummaryItem[] = [];

  for (const issue of parseResult.error.issues) {
    const fieldPath = issue.path.join('.');
    const message = issue.message;
    if (!fieldErrors[fieldPath]) {
      fieldErrors[fieldPath] = message;
      errorSummary.push({ field: fieldPath, message, targetId: getFieldTargetId(fieldPath) });
    }
  }

  return { isValid: false, fieldErrors, errorSummary };
}
