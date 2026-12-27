import { type AdminLeadsQuery, ErrorCodes } from '@site/shared';
import {
  parseErrorBody,
  triggerUnauthenticated,
  ApiError,
} from './core.js';

export function parseFilenameFromContentDisposition(header: string | null): string {
  if (!header) return 'leads-export.csv';
  const match = header.match(/filename=["']?([^"';]+)["']?/i);
  if (match && match[1]) {
    const raw = match[1].trim();
    const sanitized = raw.replace(/[^A-Za-z0-9._-]/g, '');
    if (sanitized.length > 0 && sanitized.endsWith('.csv')) {
      return sanitized;
    }
  }
  return 'leads-export.csv';
}

/**
 * GET /api/v1/admin/leads/export.csv
 * Downloads streamed CSV export of leads matching filters (capped at 10,000 rows).
 * Page and limit parameters are strictly stripped.
 */
export async function exportLeadsCsv(
  query?: Partial<AdminLeadsQuery>,
  signal?: AbortSignal,
): Promise<{ blob: Blob; filename: string }> {
  let url = '/api/v1/admin/leads/export.csv';

  if (query) {
    const searchParams = new URLSearchParams();

    if (query.status) {
      searchParams.set('status', query.status);
    }
    if (query.interestCategory) {
      searchParams.set('interestCategory', query.interestCategory);
    }
    if (query.q) {
      searchParams.set('q', query.q);
    }
    if (query.from) {
      searchParams.set(
        'from',
        query.from instanceof Date ? query.from.toISOString() : String(query.from),
      );
    }
    if (query.to) {
      searchParams.set(
        'to',
        query.to instanceof Date ? query.to.toISOString() : String(query.to),
      );
    }

    const qs = searchParams.toString();
    if (qs) {
      url += `?${qs}`;
    }
  }

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'text/csv, application/json',
    },
    credentials: 'include',
    signal,
  });

  if (response.status === 401) {
    triggerUnauthenticated();
    const errorBody = await parseErrorBody(response);
    throw new ApiError({
      status: 401,
      code: errorBody.code || ErrorCodes.UNAUTHENTICATED,
      message: errorBody.message || 'Authentication required',
      details: errorBody.details,
    });
  }

  if (!response.ok) {
    const errorBody = await parseErrorBody(response);
    const retryAfterHeader = response.headers.get('Retry-After');
    let retryAfterSeconds: number | undefined;
    if (retryAfterHeader) {
      const parsed = parseInt(retryAfterHeader, 10);
      if (!Number.isNaN(parsed)) {
        retryAfterSeconds = parsed;
      }
    }

    throw new ApiError({
      status: response.status,
      code: errorBody.code || ErrorCodes.INTERNAL,
      message: errorBody.message || `Request failed with status ${response.status}`,
      details: errorBody.details,
      retryAfterSeconds,
    });
  }

  const blob = await response.blob();
  const filename = parseFilenameFromContentDisposition(
    response.headers.get('Content-Disposition'),
  );

  return { blob, filename };
}
