/**
 * Content honesty and placeholder guards for marketing and service detail pages.
 *
 * Rule: Bracket tokens like [TO BE WRITTEN BY OWNER], [ORGANIZATION], or [X] are
 * editorial placeholders. Legitimate public marketing copy does not use bracket tokens;
 * if brackets appear, the text is treated as incomplete placeholder content and withheld.
 */

const PLACEHOLDER_BRACKET_REGEX = /\[[^\]]+\]/;

/**
 * Returns true if text is a string containing any bracketed placeholder token (e.g. [PLACEHOLDER]).
 */
export function isPlaceholder(text: string | null | undefined): boolean {
  if (typeof text !== 'string') return false;
  return PLACEHOLDER_BRACKET_REGEX.test(text);
}

/**
 * Returns true if text is a non-empty, non-whitespace string and contains no placeholder tokens.
 */
export function hasRealContent(text: string | null | undefined): text is string {
  if (typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (trimmed.length === 0) return false;
  return !isPlaceholder(trimmed);
}

/**
 * Trims text if real content; returns null if empty, whitespace, or placeholder.
 */
export function cleanText(text: string | null | undefined): string | null {
  if (!hasRealContent(text)) return null;
  return text.trim();
}

/**
 * Filters an array of strings, removing empty, whitespace-only, and placeholder items.
 * Trims all returned items.
 */
export function cleanList(list: (string | null | undefined)[] | null | undefined): string[] {
  if (!Array.isArray(list)) return [];
  const result: string[] = [];
  for (const item of list) {
    if (hasRealContent(item)) {
      result.push(item.trim());
    }
  }
  return result;
}

export interface AudienceItemInput {
  title: string;
  text?: string;
  description?: string;
}

export interface AudienceItemCleaned {
  title: string;
  text: string;
}

/**
 * Cleans audience items. Omits items with empty or placeholder title/text.
 */
export function cleanAudience(
  items: AudienceItemInput[] | null | undefined,
): AudienceItemCleaned[] {
  if (!Array.isArray(items)) return [];
  const result: AudienceItemCleaned[] = [];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const cleanedTitle = cleanText(item.title);
    const cleanedText = cleanText(item.text ?? item.description);
    if (cleanedTitle && cleanedText) {
      result.push({ title: cleanedTitle, text: cleanedText });
    }
  }

  return result;
}

export interface ProcessStepInput {
  stepNumber?: number;
  title: string;
  text?: string;
  description?: string;
}

export interface ProcessStepCleaned {
  stepNumber?: number;
  title: string;
  text: string;
}

/**
 * Cleans process steps. Omits steps with empty or placeholder title/text.
 */
export function cleanProcessSteps(
  steps: ProcessStepInput[] | null | undefined,
): ProcessStepCleaned[] {
  if (!Array.isArray(steps)) return [];
  const result: ProcessStepCleaned[] = [];

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const cleanedTitle = cleanText(step.title);
    const cleanedText = cleanText(step.text ?? step.description);
    if (cleanedTitle && cleanedText) {
      result.push({
        stepNumber: step.stepNumber,
        title: cleanedTitle,
        text: cleanedText,
      });
    }
  }

  return result;
}

export interface FaqItemInput {
  question: string;
  answer: string;
}

export interface FaqItemCleaned {
  question: string;
  answer: string;
}

/**
 * Cleans FAQ items. Omits FAQs with empty or placeholder question/answer.
 */
export function cleanFaqs(items: FaqItemInput[] | null | undefined): FaqItemCleaned[] {
  if (!Array.isArray(items)) return [];
  const result: FaqItemCleaned[] = [];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const cleanedQuestion = cleanText(item.question);
    const cleanedAnswer = cleanText(item.answer);
    if (cleanedQuestion && cleanedAnswer) {
      result.push({ question: cleanedQuestion, answer: cleanedAnswer });
    }
  }

  return result;
}

export interface BenefitItemCleaned {
  title: string;
  description: string;
}

export function cleanBenefits(benefits: {
  intro?: string | null;
  items?: Array<{ title?: string | null; description?: string | null }>;
} | null | undefined): { intro: string | null; items: BenefitItemCleaned[] } | null {
  if (!benefits || typeof benefits !== 'object') return null;
  const cleanedIntro = cleanText(benefits.intro);
  const items: BenefitItemCleaned[] = [];
  if (Array.isArray(benefits.items)) {
    for (const b of benefits.items) {
      if (!b || typeof b !== 'object') continue;
      const t = cleanText(b.title);
      const d = cleanText(b.description);
      if (t && d) {
        items.push({ title: t, description: d });
      }
    }
  }
  if (items.length === 0) return null;
  return { intro: cleanedIntro, items };
}

export interface MethodologyStepCleaned {
  name: string;
  description: string;
}

export function cleanMethodology(
  steps: Array<{ name?: string | null; description?: string | null }> | null | undefined,
): MethodologyStepCleaned[] {
  if (!Array.isArray(steps)) return [];
  const result: MethodologyStepCleaned[] = [];
  for (const s of steps) {
    if (!s || typeof s !== 'object') continue;
    const n = cleanText(s.name);
    const d = cleanText(s.description);
    if (n && d) {
      result.push({ name: n, description: d });
    }
  }
  return result;
}

export interface WhyPartnerCleaned {
  intro: string | null;
  reasons: Array<{ title: string; supportingLine?: string }>;
}

export function cleanWhyPartner(whyPartner: {
  intro?: string | null;
  reasons?: Array<{ title?: string | null; supportingLine?: string | null }>;
} | null | undefined): WhyPartnerCleaned | null {
  if (!whyPartner || typeof whyPartner !== 'object') return null;
  const cleanedIntro = cleanText(whyPartner.intro);
  const reasons: Array<{ title: string; supportingLine?: string }> = [];
  if (Array.isArray(whyPartner.reasons)) {
    for (const r of whyPartner.reasons) {
      if (!r || typeof r !== 'object') continue;
      const t = cleanText(r.title);
      const s = cleanText(r.supportingLine);
      if (t) {
        reasons.push({ title: t, supportingLine: s ?? undefined });
      }
    }
  }
  if (reasons.length === 0) return null;
  return { intro: cleanedIntro, reasons };
}

export interface DeliverableCleaned {
  title: string;
  description: string;
}

export function cleanStructuredDeliverables(
  items: Array<string | { title?: string | null; description?: string | null }> | null | undefined,
): DeliverableCleaned[] {
  if (!Array.isArray(items)) return [];
  const result: DeliverableCleaned[] = [];
  for (const item of items) {
    if (typeof item === 'string') {
      const t = cleanText(item);
      if (t) {
        result.push({ title: t, description: '' });
      }
    } else if (item && typeof item === 'object') {
      const t = cleanText(item.title);
      const d = cleanText(item.description) ?? '';
      if (t) {
        result.push({ title: t, description: d });
      }
    }
  }
  return result;
}
