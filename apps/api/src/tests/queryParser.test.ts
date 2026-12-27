import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';

describe('Milestone M2 — Simple Query Parser & Injection Resistance (SEC-031)', () => {
  it('parses ?a[$ne]=1 as flat literal string key and NEVER as a nested object', async () => {
    let capturedQuery: unknown;
    const app = createApp({
      env: mockTestEnv,
      configureRoutes: (a) => {
        a.get('/api/v1/test-query', (req, res) => {
          capturedQuery = req.query;
          res.json({ ok: true });
        });
      },
    });

    const res = await request(app).get('/api/v1/test-query?filter[$ne]=admin&normal=value');
    expect(res.status).toBe(200);

    // In Express with 'query parser' set to 'simple', keys are NOT parsed as nested objects
    expect(capturedQuery).toEqual({
      'filter[$ne]': 'admin',
      normal: 'value',
    });

    // Explicitly verify it is not a nested object
    const queryMap = capturedQuery as Record<string, unknown>;
    expect(queryMap.filter).toBeUndefined();
    expect(typeof capturedQuery).toBe('object');
    expect(typeof queryMap['filter[$ne]']).toBe('string');
  });
});
