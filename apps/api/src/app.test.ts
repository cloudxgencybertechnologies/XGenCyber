import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from './app.js';

import { mockTestEnv } from './tests/testEnv.js';

describe('API App (M0)', () => {
  it('GET /api/v1/health returns 200 and { status: "ok" }', async () => {
    const app = createApp({ env: mockTestEnv });
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
