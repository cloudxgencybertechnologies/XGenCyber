import { validateSourceUrl } from '@site/shared';

export interface NewsroomModalFormState {
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  itemDate: string;
}

export function validateNewsroomForm(state: NewsroomModalFormState): {
  valid: boolean;
  error?: string;
  clean?: {
    title: string;
    summary: string;
    sourceName: string;
    sourceUrl: string;
    itemDate: Date;
  };
} {
  const cleanTitle = state.title.trim();
  const cleanSummary = state.summary.trim();
  const cleanSource = state.sourceName.trim();
  const cleanUrl = state.sourceUrl.trim();

  if (!cleanTitle) {
    return { valid: false, error: 'Title is required.' };
  }
  if (cleanTitle.length > 140) {
    return { valid: false, error: 'Title must be at most 140 characters.' };
  }
  if (/\[.*?\]/.test(cleanTitle)) {
    return { valid: false, error: 'Bracket placeholders are not allowed in the title.' };
  }

  if (!cleanSummary) {
    return { valid: false, error: 'Summary is required.' };
  }
  if (cleanSummary.length > 300) {
    return { valid: false, error: 'Summary must be at most 300 characters.' };
  }
  if (/\[.*?\]/.test(cleanSummary)) {
    return { valid: false, error: 'Bracket placeholders are not allowed in the summary.' };
  }

  if (!cleanSource) {
    return { valid: false, error: 'Source name is required.' };
  }
  if (cleanSource.length > 80) {
    return { valid: false, error: 'Source name must be at most 80 characters.' };
  }
  if (/\[.*?\]/.test(cleanSource)) {
    return { valid: false, error: 'Bracket placeholders are not allowed in the source name.' };
  }

  const urlCheck = validateSourceUrl(cleanUrl);
  if (!urlCheck.valid) {
    return {
      valid: false,
      error: `Invalid source URL: ${urlCheck.error || 'must be valid https:// URL'}`,
    };
  }

  const parsedDate = new Date(state.itemDate);
  if (isNaN(parsedDate.getTime()) || parsedDate.getTime() > Date.now() + 86400000) {
    return { valid: false, error: 'Item date cannot be in the future.' };
  }

  return {
    valid: true,
    clean: {
      title: cleanTitle,
      summary: cleanSummary,
      sourceName: cleanSource,
      sourceUrl: cleanUrl,
      itemDate: parsedDate,
    },
  };
}
