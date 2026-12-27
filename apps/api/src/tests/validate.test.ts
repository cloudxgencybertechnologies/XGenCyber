import { describe, it, expect } from 'vitest';
import request from 'supertest';
import express from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { errorHandler } from '../middleware/error.js';

describe('Milestone M2 — Validation Middleware & Express 5 Query Handling (SEC-030)', () => {
  const testApp = express();
  testApp.use(express.json());

  const querySchema = z.strictObject({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  });

  const bodySchema = z.strictObject({
    title: z.string().min(3),
    count: z.number().int().min(0),
  });

  let capturedValidated: unknown;
  let capturedQuery: unknown;

  testApp.post(
    '/test-validate',
    validate({ query: querySchema, body: bodySchema }),
    (req, res) => {
      capturedValidated = req.validated;
      capturedQuery = req.query;
      res.json({ success: true, validated: req.validated });
    },
  );

  testApp.use(errorHandler);

  it('validates query and body without mutating read-only req.query and stores in req.validated', async () => {
    const res = await request(testApp)
      .post('/test-validate?page=2&limit=30')
      .send({ title: 'Valid Title', count: 5 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    // Express 5 query remains unmodified strings
    expect(capturedQuery).toEqual({ page: '2', limit: '30' });

    // Validated typed and coerced objects stored in req.validated
    expect(capturedValidated).toEqual({
      query: { page: 2, limit: 30 },
      body: { title: 'Valid Title', count: 5 },
    });
  });

  it('responds with 400 Bad Request and validation details on invalid input', async () => {
    const res = await request(testApp)
      .post('/test-validate?page=0') // page < 1 fails
      .send({ title: 'ab', count: -1 }); // title too short, count < 0

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toBeDefined();
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(2);
  });
});
