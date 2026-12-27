import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';

describe('Milestone M2 — Content-Type & Body-Parser Error Mapping (SEC-034)', () => {
  const app = createApp({ env: mockTestEnv });

  it('rejects non-JSON Content-Type on write endpoints with 415 Unsupported Media Type', async () => {
    const res = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'text/plain')
      .send('plain text payload');

    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect(res.body.error.message).toContain('Content-Type must be application/json');
  });

  it('maps malformed JSON syntax errors to 400 Bad Request with generic message', async () => {
    const res = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send('{"name": "broken json without closing bracket');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toBe('Malformed JSON payload');
  });

  it('maps payload exceeding 100kb limit to 413 Payload Too Large (SEC-034)', async () => {
    const oversizedPayload = {
      data: 'a'.repeat(1024 * 105), // 105 kb string
    };

    const res = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send(oversizedPayload);

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(res.body.error.message).toBe('Payload exceeds 100kb limit');
  });

  it('allows bodyless POST requests without Content-Type (e.g. logout, publish)', async () => {
    const testApp = createApp({
      env: mockTestEnv,
      configureRoutes: (a) => {
        a.post('/api/v1/test-bodyless-post', (_req, res) => {
          res.json({ success: true });
        });
      },
    });

    const res = await request(testApp).post('/api/v1/test-bodyless-post');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });
  });

  it('allows bodyless DELETE requests without Content-Type', async () => {
    const testApp = createApp({
      env: mockTestEnv,
      configureRoutes: (a) => {
        a.delete('/api/v1/test-delete', (_req, res) => {
          res.json({ deleted: true });
        });
      },
    });

    const res = await request(testApp).delete('/api/v1/test-delete');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ deleted: true });
  });

  it('allows DELETE requests with application/json body', async () => {
    const testApp = createApp({
      env: mockTestEnv,
      configureRoutes: (a) => {
        a.delete('/api/v1/test-delete-body', (req, res) => {
          res.json({ deletedIds: (req.body as { ids?: string[] }).ids });
        });
      },
    });

    const res = await request(testApp)
      .delete('/api/v1/test-delete-body')
      .set('Content-Type', 'application/json')
      .send({ ids: ['id1', 'id2'] });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ deletedIds: ['id1', 'id2'] });
  });

  it('rejects DELETE requests with non-JSON body with 415', async () => {
    const testApp = createApp({
      env: mockTestEnv,
      configureRoutes: (a) => {
        a.delete('/api/v1/test-delete-invalid', (_req, res) => {
          res.json({ ok: true });
        });
      },
    });

    const res = await request(testApp)
      .delete('/api/v1/test-delete-invalid')
      .set('Content-Type', 'text/plain')
      .send('raw text data');

    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });
});
