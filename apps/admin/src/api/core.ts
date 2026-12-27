import { ErrorCodes, z } from '@site/shared';

export interface ApiErrorParams {
  status: number;
  code: string;
  message: string;
  details?: unknown;
  retryAfterSeconds?: number;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  readonly retryAfterSeconds?: number;

  constructor(params: ApiErrorParams) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
    this.retryAfterSeconds = params.retryAfterSeconds;
  }
}

export function formatIfMatch(revision: number): string {
  return `"${revision}"`;
}

export function parseETag(etag: string | null | undefined): number | null {
  if (!etag) return null;
  const match = etag.trim().match(/^(?:W\/)?"?(\d+)"?$/);
  if (!match || !match[1]) return null;
  const parsed = parseInt(match[1], 10);
  return Number.isNaN(parsed) ? null : parsed;
}

let cachedCsrfToken: string | null = null;
export function getCachedCsrfToken(): string | null { return cachedCsrfToken; }
export function setCachedCsrfToken(token: string | null): void { cachedCsrfToken = token; }
export function clearCachedCsrfToken(): void { cachedCsrfToken = null; }

type UnauthenticatedHandler = () => void;
let unauthenticatedHandler: UnauthenticatedHandler | null = null;
let isHandling401 = false;

export function setOnUnauthenticated(handler: UnauthenticatedHandler | null): void {
  unauthenticatedHandler = handler;
  isHandling401 = false;
}

export function triggerUnauthenticated(): void {
  if (isHandling401) return;
  isHandling401 = true;
  clearCachedCsrfToken();
  try {
    unauthenticatedHandler?.();
  } finally {
    queueMicrotask(() => {
      isHandling401 = false;
    });
  }
}

interface RequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  isRetry?: boolean;
  skipCsrf?: boolean;
  signal?: AbortSignal;
}

export interface ApiResponse<T> {
  data: T;
  etag: number | null;
  headers: Headers;
}

const MutatingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isCredentialEndpoint(path: string): boolean {
  return (
    path === '/api/v1/admin/auth/login' || path.endsWith('/admin/auth/login') ||
    path === '/api/v1/admin/auth/mfa/verify' || path.endsWith('/mfa/verify') ||
    path === '/api/v1/admin/auth/mfa/enroll/initiate' || path.endsWith('/mfa/enroll/initiate') ||
    path === '/api/v1/admin/auth/mfa/enroll/start' || path.endsWith('/mfa/enroll/start') ||
    path === '/api/v1/admin/auth/mfa/enroll/confirm' || path.endsWith('/mfa/enroll/confirm') ||
    path === '/api/v1/admin/auth/accept-invite' || path.endsWith('/accept-invite')
  );
}

export async function apiFetch<T>(
  endpoint: string,
  schema: z.ZodType<T>,
  options: RequestOptions = {},
): Promise<ApiResponse<T>> {
  const method = (options.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers || {}),
  };

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (options.body !== undefined && options.body !== null && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  if (MutatingMethods.has(method) && !options.skipCsrf && !headers['X-CSRF-Token']) {
    if (!cachedCsrfToken) {
      await fetchCsrfTokenInternal();
    }
    if (cachedCsrfToken) {
      headers['X-CSRF-Token'] = cachedCsrfToken;
    }
  }

  const url = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

  let requestBody: BodyInit | undefined;
  if (isFormData) {
    requestBody = options.body as FormData;
  } else if (options.body !== undefined && options.body !== null) {
    requestBody = JSON.stringify(options.body);
  }

  const response = await fetch(url, {
    method,
    headers,
    credentials: 'include',
    body: requestBody,
    signal: options.signal,
  });

  const etag = parseETag(response.headers.get('ETag'));

  if (response.status === 401) {
    if (!isCredentialEndpoint(url)) {
      triggerUnauthenticated();
    }
    const errorBody = await parseErrorBody(response);
    throw new ApiError({
      status: 401,
      code: errorBody.code || ErrorCodes.UNAUTHENTICATED,
      message: errorBody.message || 'Authentication required',
      details: errorBody.details,
    });
  }

  if (response.status === 403 && !options.isRetry && MutatingMethods.has(method)) {
    const errorBody = await parseErrorBody(response);
    if (errorBody.code === ErrorCodes.CSRF_INVALID) {
      clearCachedCsrfToken();
      await fetchCsrfTokenInternal();
      return apiFetch<T>(endpoint, schema, {
        ...options,
        isRetry: true,
        headers: {
          ...options.headers,
          ...(cachedCsrfToken ? { 'X-CSRF-Token': cachedCsrfToken } : {}),
        },
      });
    }
    throw new ApiError({
      status: 403,
      code: errorBody.code || ErrorCodes.FORBIDDEN,
      message: errorBody.message || 'Forbidden',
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

  let rawJson: unknown = null;
  if (response.status !== 204) {
    const text = await response.text();
    if (text) {
      try {
        rawJson = JSON.parse(text);
      } catch {
        throw new ApiError({
          status: response.status,
          code: ErrorCodes.INTERNAL,
          message: 'Malformed JSON response from server',
        });
      }
    }
  }

  const parseResult = schema.safeParse(rawJson);
  if (!parseResult.success) {
    if (import.meta.env?.DEV) {
      const issuePaths = parseResult.error.issues.flatMap((issue) => {
        if ('keys' in issue && Array.isArray((issue as { keys?: unknown }).keys)) {
          return (issue as { keys: string[] }).keys;
        }
        return [issue.path.join('.') || '<root>'];
      });
      console.warn(`[apiFetch] Schema validation failed for ${endpoint}:`, issuePaths);
    }
    throw new ApiError({
      status: response.status,
      code: ErrorCodes.INTERNAL,
      message: 'Server response failed client schema validation',
      details: parseResult.error.format(),
    });
  }

  return {
    data: parseResult.data,
    etag,
    headers: response.headers,
  };
}

export async function parseErrorBody(
  response: Response,
): Promise<{ code?: string; message?: string; details?: unknown }> {
  try {
    const text = await response.text();
    if (!text) return {};
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      if ('error' in parsed) {
        const err = (parsed as { error?: unknown }).error;
        if (err && typeof err === 'object' && !Array.isArray(err)) {
          return err as { code?: string; message?: string; details?: unknown };
        }
        return {};
      }
      return parsed as { code?: string; message?: string; details?: unknown };
    }
    return {};
  } catch {
    return {};
  }
}

const CsrfResponseSchema = z.strictObject({
  csrfToken: z.string().min(1),
});

async function fetchCsrfTokenInternal(): Promise<string> {
  const response = await fetch('/api/v1/admin/auth/csrf', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!response.ok) {
    const errorBody = await parseErrorBody(response);
    throw new ApiError({
      status: response.status,
      code: errorBody.code || ErrorCodes.UNAUTHENTICATED,
      message: errorBody.message || 'Failed to fetch CSRF token',
      details: errorBody.details,
    });
  }

  const json = await response.json();
  const parsed = CsrfResponseSchema.parse(json);
  cachedCsrfToken = parsed.csrfToken;
  return parsed.csrfToken;
}

export async function getCsrfToken(): Promise<{ csrfToken: string }> {
  const result = await apiFetch('/api/v1/admin/auth/csrf', CsrfResponseSchema, {
    method: 'GET',
    skipCsrf: true,
  });
  cachedCsrfToken = result.data.csrfToken;
  return result.data;
}

export const SuccessResponseSchema = z.strictObject({
  success: z.literal(true),
});
export type SuccessResponse = z.infer<typeof SuccessResponseSchema>;
