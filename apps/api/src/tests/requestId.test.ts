import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';

describe('Milestone M2 — Request ID Attribution', () => {
  const app = createApp({ env: mockTestEnv });

  it('generates a server-side UUID when client sends no X-Request-Id header', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);

    const requestId = res.headers['x-request-id'];
    expect(requestId).toBeDefined();
    // UUID v4 regex
    expect(requestId).toMatch(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/);
  });

  it('accepts valid client-supplied X-Request-Id matching strict format', async () => {
    const customId = 'client-generated-request-id-12345';
    const res = await request(app)
      .get('/api/v1/health')
      .set('X-Request-Id', customId);

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe(customId);
  });

  it('rejects invalid or injection-like client X-Request-Id and generates a fresh server UUID', async () => {
    const badId = 'short<script>alert(1)</script>';
    const res = await request(app)
      .get('/api/v1/health')
      .set('X-Request-Id', badId);

    expect(res.status).toBe(200);
    const returnedId = res.headers['x-request-id'];
    expect(returnedId).not.toBe(badId);
    expect(returnedId).toMatch(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/);
  });
});
