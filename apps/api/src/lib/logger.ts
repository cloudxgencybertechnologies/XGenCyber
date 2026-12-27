import pino, { type Logger, type LoggerOptions } from 'pino';
import type { IncomingMessage, ServerResponse } from 'http';
import type { ZodError } from 'zod';

export const logRedactionPaths = [
  'req.headers.cookie',
  'req.headers.authorization',
  'req.headers["x-csrf-token"]',
  'password',
  'currentPassword',
  'newPassword',
  'passwordHash',
  'token',
  'turnstileToken',
  'inviteToken',
  'secret',
  'sessionSecret',
  'secretEnc',
  'mfaCode',
  'recoveryCodes',
  'notes',
  '*.password',
  '*.*.password',
  '*.currentPassword',
  '*.newPassword',
  '*.passwordHash',
  '*.*.passwordHash',
  '*.token',
  '*.*.token',
  '*.turnstileToken',
  '*.inviteToken',
  '*.secret',
  '*.*.secret',
  '*.sessionSecret',
  '*.secretEnc',
  '*.mfaCode',
  '*.recoveryCodes',
  '*.notes',
];

export interface SafeRequestLog {
  id?: string;
  method?: string;
  path?: string;
}

export interface SafeResponseLog {
  statusCode?: number;
}

export const allowlistSerializers = {
  // Allowlist serializer: only emits id, method, path without query string (no query, no headers, no body)
  req(req: IncomingMessage & { id?: string; originalUrl?: string; baseUrl?: string; path?: string }): SafeRequestLog {
    const rawPath = req.originalUrl || req.url || '';
    const cleanPath = rawPath.split('?')[0] || '/';
    return {
      id: req.id,
      method: req.method,
      path: cleanPath,
    };
  },
  res(res: ServerResponse): SafeResponseLog {
    return {
      statusCode: res.statusCode,
    };
  },
};

export function createLogger(options?: LoggerOptions, destination?: pino.DestinationStream): Logger {
  const isDev = process.env.NODE_ENV === 'development';

  const defaultOptions: LoggerOptions = {
    level: process.env.LOG_LEVEL || (isDev ? 'debug' : 'info'),
    redact: {
      paths: logRedactionPaths,
      censor: '[REDACTED]',
    },
    serializers: allowlistSerializers,
    base: {
      pid: process.pid,
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    ...options,
  };

  if (destination) {
    return pino(defaultOptions, destination);
  }

  return pino(defaultOptions);
}

export const logger = createLogger();

export interface SafeValidationErrorIssue {
  path: string;
  code: string;
}

/**
 * Logs validation failures with issue paths and error codes ONLY, never received input values (SEC-060, SEC-071).
 */
export function logValidationError(
  log: Logger,
  context: { requestId?: string; path?: string },
  error: ZodError,
): void {
  const safeIssues: SafeValidationErrorIssue[] = error.issues.map((issue) => ({
    path: issue.path.join('.'),
    code: issue.code,
  }));

  log.warn(
    {
      requestId: context.requestId,
      path: context.path,
      validationIssues: safeIssues,
    },
    'Request validation failed',
  );
}
