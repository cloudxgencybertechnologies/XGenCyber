import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';

describe('Milestone M2 — Central Error Handler (SEC-064)', () => {
  it('returns generic JSON 404 for unknown routes', async () => {
    const app = createApp({ env: mockTestEnv });
    const res = await request(app).get('/api/v1/unknown-endpoint');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });

  it('maps Mongoose duplicate key 11000 to 409 Conflict without index names', async () => {
    const app = createApp({
      env: mockTestEnv,
      configureRoutes: (a) => {
        a.get('/api/v1/test-duplicate', () => {
          const mongoError = Object.assign(
            new Error('E11000 duplicate key error collection: sitedb.users index: email_1 dup key: { email: "admin@domain.com" }'),
            { code: 11000 },
          );
          throw mongoError;
        });
      },
    });

    const res = await request(app).get('/api/v1/test-duplicate');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: {
        code: 'CONFLICT',
        message: 'Resource already exists',
      },
    });

    // Ensure index name 'email_1' and duplicate value are NOT exposed in client response
    expect(JSON.stringify(res.body)).not.toContain('email_1');
    expect(JSON.stringify(res.body)).not.toContain('admin@domain.com');
  });

  it('maps Mongoose ValidationError to 400 Bad Request', async () => {
    const app = createApp({
      env: mockTestEnv,
      configureRoutes: (a) => {
        a.get('/api/v1/test-mongoose-val', () => {
          const valError = Object.assign(new Error('Validation failed'), { name: 'ValidationError' });
          throw valError;
        });
      },
    });

    const res = await request(app).get('/api/v1/test-mongoose-val');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toBe('Validation failed');
  });

  it('maps unhandled 500 errors to generic message without stack traces or path disclosure (SEC-064)', async () => {
    const app = createApp({
      env: mockTestEnv,
      configureRoutes: (a) => {
        a.get('/api/v1/test-fatal-error', () => {
          throw new Error('Database connection failed at /internal/app/secret/db.ts:42');
        });
      },
    });

    const res = await request(app).get('/api/v1/test-fatal-error');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: {
        code: 'INTERNAL',
        message: 'Internal server error',
      },
    });

    // Verify stack traces and internal paths are never leaked to client
    const rawBody = JSON.stringify(res.body);
    expect(rawBody).not.toContain('stack');
    expect(rawBody).not.toContain('Database connection failed');
    expect(rawBody).not.toContain('/internal/app/secret/db.ts');
  });
});
