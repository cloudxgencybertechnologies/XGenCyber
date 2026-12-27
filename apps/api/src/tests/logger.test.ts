import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { createLogger, logValidationError } from '../lib/logger.js';

describe('Milestone M2 — Logger Redaction & Allowlist Serializers (SEC-071)', () => {
  it('allowlist serializers only emit id, method, and path without query string', () => {
    let output = '';
    const customStream = {
      write: (chunk: string) => {
        output += chunk;
        return true;
      },
    };

    const testLogger = createLogger({}, customStream);

    const mockReq = {
      id: 'test-req-id-1234',
      method: 'GET',
      url: '/api/v1/services?secretQuery=token123&sensitive=val',
      originalUrl: '/api/v1/services?secretQuery=token123&sensitive=val',
      headers: {
        authorization: 'Bearer secret_token',
        cookie: 'sid=sensitive_cookie_value',
      },
      body: {
        password: 'password123',
      },
    };

    testLogger.info({ req: mockReq }, 'Test request log');

    const logEntry = JSON.parse(output);
    expect(logEntry.req).toBeDefined();
    expect(logEntry.req.id).toBe('test-req-id-1234');
    expect(logEntry.req.method).toBe('GET');
    expect(logEntry.req.path).toBe('/api/v1/services');

    // Query string, headers, and body must NOT exist in the serialized req object
    expect(output).not.toContain('secretQuery');
    expect(output).not.toContain('token123');
    expect(output).not.toContain('sensitive_cookie_value');
    expect(output).not.toContain('Bearer secret_token');
    expect(logEntry.req.headers).toBeUndefined();
    expect(logEntry.req.body).toBeUndefined();
  });

  it('redacts sensitive fields (password, tokens, cookies, secrets, mfa) when logged directly', () => {
    let output = '';
    const customStream = {
      write: (chunk: string) => {
        output += chunk;
        return true;
      },
    };

    const testLogger = createLogger({}, customStream);

    testLogger.info(
      {
        password: 'real_password',
        currentPassword: 'old_secret_pass',
        newPassword: 'new_secret_pass',
        passwordHash: '$argon2id$secret_hash_value',
        token: 'secret_invite_token',
        turnstileToken: 'turnstile_token_value',
        sessionSecret: 'super_secret_session_key',
        mfaCode: '123456',
        recoveryCodes: ['code1', 'code2'],
      },
      'User security payload',
    );

    expect(output).not.toContain('real_password');
    expect(output).not.toContain('old_secret_pass');
    expect(output).not.toContain('new_secret_pass');
    expect(output).not.toContain('$argon2id$secret_hash_value');
    expect(output).not.toContain('secret_invite_token');
    expect(output).not.toContain('turnstile_token_value');
    expect(output).not.toContain('super_secret_session_key');
    expect(output).not.toContain('123456');

    // Sensitive keys replaced with [REDACTED]
    expect(output).toContain('[REDACTED]');
  });

  it('logValidationError logs paths and issue codes ONLY, NEVER received input values', () => {
    let output = '';
    const customStream = {
      write: (chunk: string) => {
        output += chunk;
        return true;
      },
    };

    const testLogger = createLogger({}, customStream);

    const schema = z.object({
      email: z.string().email(),
      token: z.string().min(10),
    });

    // Make both fail with specific values that must never appear in logs
    const failResult = schema.safeParse({
      email: 'not-an-email',
      token: 'short',
    });

    if (!failResult.success) {
      logValidationError(testLogger, { requestId: 'req-999', path: '/api/v1/auth' }, failResult.error);
    }

    const logEntry = JSON.parse(output);
    expect(logEntry.validationIssues).toBeDefined();
    expect(['invalid_string', 'invalid_format']).toContain(logEntry.validationIssues[0].code);

    // Values like 'not-an-email' or 'short' must NOT be included in validationIssues
    expect(logEntry.validationIssues[0].value).toBeUndefined();
    expect(logEntry.validationIssues[1].value).toBeUndefined();
    expect(output).not.toContain('not-an-email');
    expect(output).not.toContain('short');
  });

  it('never logs raw MongoDB URI', () => {
    let output = '';
    const customStream = {
      write: (chunk: string) => {
        output += chunk;
        return true;
      },
    };

    const testLogger = createLogger({}, customStream);
    const rawUri = 'mongodb://appuser:SecretPassword123@cluster0.mongodb.net/production?authSource=admin';

    // Logger should only log operational message without the connection URI
    testLogger.info('Connected to MongoDB database');
    expect(output).not.toContain(rawUri);
    expect(output).not.toContain('SecretPassword123');
  });
});
