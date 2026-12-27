import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';
import { ErrorCodes } from '@site/shared';

describe('ITEM A (reduced) - Origin enforcement and exact "Forbidden" message', () => {
  const app = createApp({ env: mockTestEnv });

  it('rejects missing or wrong Origin with exact message "Forbidden" on admin mutating requests', async () => {
    const resNoOrigin = await request(app)
      .post('/api/v1/admin/ping')
      .set('Content-Type', 'application/json')
      .send({ data: 1 });

    expect(resNoOrigin.status).toBe(403);
    expect(resNoOrigin.body).toEqual({
      error: {
        code: ErrorCodes.FORBIDDEN,
        message: 'Forbidden',
      },
    });

    const resEvilOrigin = await request(app)
      .post('/api/v1/admin/ping')
      .set('Origin', 'https://evil.com')
      .set('Content-Type', 'application/json')
      .send({ data: 1 });

    expect(resEvilOrigin.status).toBe(403);
    expect(resEvilOrigin.body).toEqual({
      error: {
        code: ErrorCodes.FORBIDDEN,
        message: 'Forbidden',
      },
    });
  });

  it('rejects wrong Origin with exact message "Forbidden" on lead submissions', async () => {
    const res = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', 'https://evil.com')
      .set('Content-Type', 'application/json')
      .send({ data: 'lead' });

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: {
        code: ErrorCodes.FORBIDDEN,
        message: 'Forbidden',
      },
    });
  });

  const urlVariants = [
    '/api/v1/admin/auth/login',
    '/api/v1/admin/auth/login/',
    '/api/v1//admin/auth/login',
    '//api/v1/admin/auth/login',
    '/api//v1/admin/auth/login',
    '/api/v1/admin/auth/login;x=1',
    '/api/v1/admin/auth/login?x=1',
    '/api/v1/admin/%2e/auth/login',
    '/api/v1/ADMIN/auth/login',
  ];

  const originCases = [
    { name: 'no Origin', origin: undefined },
    { name: 'Origin https://evil.com', origin: 'https://evil.com' },
    { name: 'Origin null', origin: 'null' },
  ];

  for (const url of urlVariants) {
    for (const { name, origin } of originCases) {
      it(`URL variant: ${url} with ${name} returns only 403 or 404`, async () => {
        let req = request(app)
          .post(url)
          .set('Content-Type', 'application/json');
        if (origin !== undefined) {
          req = req.set('Origin', origin);
        }
        const res = await req.send({});
        expect([403, 404]).toContain(res.status);
      });
    }
  }

  it('by construction: route registered through configureRoutes enforces admin origin', async () => {
    const testApp = createApp({
      env: mockTestEnv,
      configureRoutes: (expressApp) => {
        expressApp.post('/api/v1/admin/test-origin', (_req, res) => {
          res.status(200).json({ ok: true });
        });
      },
    });

    // Without origin -> 403
    const resWithoutOrigin = await request(testApp)
      .post('/api/v1/admin/test-origin')
      .set('Content-Type', 'application/json')
      .send({});
    expect(resWithoutOrigin.status).toBe(403);
    expect(resWithoutOrigin.body.error.code).toBe(ErrorCodes.FORBIDDEN);

    // With evil origin -> 403
    const resEvil = await request(testApp)
      .post('/api/v1/admin/test-origin')
      .set('Origin', 'https://evil.com')
      .set('Content-Type', 'application/json')
      .send({});
    expect(resEvil.status).toBe(403);

    // With correct origin -> reaches handler (200)
    const resValid = await request(testApp)
      .post('/api/v1/admin/test-origin')
      .set('Origin', mockTestEnv.ADMIN_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({});
    expect(resValid.status).toBe(200);
    expect(resValid.body).toEqual({ ok: true });
  });
});
