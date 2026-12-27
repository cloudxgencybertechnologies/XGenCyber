/**
 * Minimal sanitized logger module for apps/web.
 * Logs one-line messages with endpoint path and status/error name only.
 * Designed never to log request bodies, parameters, or sensitive data.
 */

export function logApiWarn(endpoint: string, statusOrError: string | number): void {
  console.warn(`[api-client] ${endpoint}: ${statusOrError}`);
}

export function logAppError(detail?: string): void {
  console.error(`[app-error] ${detail || 'UnknownError'}`);
}
