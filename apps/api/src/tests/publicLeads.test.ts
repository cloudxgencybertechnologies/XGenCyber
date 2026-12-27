import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { ErrorCodes } from '@site/shared';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';
import { Lead, computeLeadExpiresAt } from '../models/Lead.js';
import { Service } from '../models/Service.js';
import { Setting } from '../models/Setting.js';
import { RateLimitCounter } from '../models/RateLimitCounter.js';
import { type CaptchaVerifier, CaptchaUnavailableError } from '../services/captcha.js';
import type { EmailTransport, EmailMessage } from '../services/transports/index.js';
import * as cryptoModule from '../lib/crypto.js';
import { hashIp } from '../lib/crypto.js';
import * as clientIpModule from '../lib/clientIp.js';
import { logger } from '../lib/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class MockCaptchaVerifier implements CaptchaVerifier {
  public verifyFn = vi.fn<[string], Promise<{ ok: boolean }>>().mockResolvedValue({ ok: true });

  async verify(token: string): Promise<{ ok: boolean }> {
    return this.verifyFn(token);
  }
}

class MockEmailTransport implements EmailTransport {
  public sentMessages: EmailMessage[] = [];
  public sendFn = vi.fn<[EmailMessage], Promise<void>>().mockImplementation(async (msg) => {
    this.sentMessages.push(msg);
  });

  async send(message: EmailMessage): Promise<void> {
    return this.sendFn(message);
  }
}

describe('Milestone M5 — Public Leads Route (ITEM F)', () => {
  let dbHandle: TestDatabaseHandle;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await Lead.createIndexes();
    await Service.createIndexes();
    await Setting.createIndexes();
    await RateLimitCounter.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    await Lead.deleteMany({});
    await Service.deleteMany({});
    await Setting.deleteMany({});
    await RateLimitCounter.deleteMany({});
    vi.restoreAllMocks();
  });

  it('fails if app.ts still contains the stub response text "lead received"', () => {
    const appTsContent = fs.readFileSync(path.resolve(__dirname, '../app.ts'), 'utf-8');
    expect(appTsContent).not.toContain('lead received');
  });

  it('an invalid body -> 400 and the RateLimitCounter collection is untouched', async () => {
    const app = createApp({ env: mockTestEnv });

    const res = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        name: 'A', // too short (< 2)
        // missing email, etc.
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    const counterCount = await RateLimitCounter.countDocuments();
    expect(counterCount).toBe(0);
  });

  it('the 6th request -> 429 and the captcha verifier is NOT called', async () => {
    const mockVerifier = new MockCaptchaVerifier();
    const mockTransport = new MockEmailTransport();
    const app = createApp({
      env: mockTestEnv,
      captchaVerifier: mockVerifier,
      emailTransport: mockTransport,
    });

    for (let i = 1; i <= 5; i++) {
      const res = await request(app)
        .post('/api/v1/public/leads')
        .set('Origin', mockTestEnv.WEB_ORIGIN)
        .set('Content-Type', 'application/json')
        .send({
          name: `User ${i}`,
          email: `user${i}@example.com`,
          interestCategory: 'security',
          message: `Detailed inquiry message number ${i} for services`,
          consent: true,
          turnstileToken: `valid-token-${i}`,
        });
      expect(res.status).toBe(201);
    }

    expect(mockVerifier.verifyFn).toHaveBeenCalledTimes(5);

    // 6th request from the same IP (default 127.0.0.1 in supertest)
    const sixthRes = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        name: 'User Six',
        email: 'user6@example.com',
        interestCategory: 'security',
        message: 'Detailed inquiry message number 6 for services',
        consent: true,
        turnstileToken: 'valid-token-6',
      });

    expect(sixthRes.status).toBe(429);
    expect(sixthRes.body.error.code).toBe(ErrorCodes.RATE_LIMITED);
    expect(sixthRes.headers['retry-after']).toBeDefined();
    // Captcha verifier must NOT be called on 6th request
    expect(mockVerifier.verifyFn).toHaveBeenCalledTimes(5);
  });

  it('honeypot -> 201 with the identical body, no lead, no verifier call, no email', async () => {
    const mockVerifier = new MockCaptchaVerifier();
    const mockTransport = new MockEmailTransport();
    const app = createApp({
      env: mockTestEnv,
      captchaVerifier: mockVerifier,
      emailTransport: mockTransport,
    });

    const res = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        name: 'Spam Bot',
        email: 'bot@spammer.com',
        interestCategory: 'security',
        message: 'Spam message that should be silently dropped by honeypot',
        consent: true,
        turnstileToken: 'dummy-token',
        website: 'https://spamwebsite.com',
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ data: { received: true } });

    expect(await Lead.countDocuments()).toBe(0);
    expect(mockVerifier.verifyFn).not.toHaveBeenCalled();
    expect(mockTransport.sendFn).not.toHaveBeenCalled();
  });

  it('captcha rejected -> 400 CAPTCHA_FAILED', async () => {
    const mockVerifier = new MockCaptchaVerifier();
    mockVerifier.verifyFn.mockResolvedValueOnce({ ok: false });
    const mockTransport = new MockEmailTransport();
    const app = createApp({
      env: mockTestEnv,
      captchaVerifier: mockVerifier,
      emailTransport: mockTransport,
    });

    const res = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        name: 'Jane Doe',
        email: 'jane@example.com',
        interestCategory: 'ai',
        message: 'Inquiry message about AI integration services',
        consent: true,
        turnstileToken: 'bad-token',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(ErrorCodes.CAPTCHA_FAILED);
    expect(await Lead.countDocuments()).toBe(0);
  });

  it('verifier throws unavailable -> 503 SERVICE_UNAVAILABLE and nothing saved', async () => {
    const mockVerifier = new MockCaptchaVerifier();
    mockVerifier.verifyFn.mockRejectedValueOnce(new CaptchaUnavailableError('Turnstile timeout'));
    const app = createApp({
      env: mockTestEnv,
      captchaVerifier: mockVerifier,
    });

    const res = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        name: 'Jane Doe',
        email: 'jane@example.com',
        interestCategory: 'security',
        message: 'Inquiry message when Turnstile is down',
        consent: true,
        turnstileToken: 'token',
      });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe(ErrorCodes.SERVICE_UNAVAILABLE);
    expect(await Lead.countDocuments()).toBe(0);
  });

  it('draft slug and unknown slug -> identical 400 bodies', async () => {
    await Service.create({
      title: 'Draft Penetration Testing',
      slug: 'draft-pen-test',
      summary: 'Draft summary of testing service',
      category: 'security',
      group: new mongoose.Types.ObjectId(),
      overview: ['Draft overview paragraph.'],
      iconKey: 'shield-check',
      order: 1,
      status: 'draft',
    });

    const mockVerifier = new MockCaptchaVerifier();
    const app = createApp({
      env: mockTestEnv,
      captchaVerifier: mockVerifier,
    });

    const draftRes = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        name: 'John Doe',
        email: 'john@example.com',
        interestCategory: 'security',
        serviceSlug: 'draft-pen-test',
        message: 'Requesting draft service pen testing',
        consent: true,
        turnstileToken: 'token',
      });

    const unknownRes = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        name: 'John Doe',
        email: 'john@example.com',
        interestCategory: 'security',
        serviceSlug: 'non-existent-service-slug',
        message: 'Requesting draft service pen testing',
        consent: true,
        turnstileToken: 'token',
      });

    expect(draftRes.status).toBe(400);
    expect(unknownRes.status).toBe(400);
    expect(draftRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    expect(draftRes.body).toEqual(unknownRes.body);
    expect(draftRes.text).toBe(unknownRes.text);
  });

  it('duplicate -> identical 201, a single lead, a single notification', async () => {
    const mockVerifier = new MockCaptchaVerifier();
    const mockTransport = new MockEmailTransport();
    const app = createApp({
      env: mockTestEnv,
      captchaVerifier: mockVerifier,
      emailTransport: mockTransport,
    });

    const payload = {
      name: 'Duplicate Sender',
      email: 'dup@example.com',
      interestCategory: 'both' as const,
      message: 'This is the exact duplicate message submitted twice',
      consent: true as const,
      turnstileToken: 'token-1',
    };

    const firstRes = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send(payload);

    expect(firstRes.status).toBe(201);
    expect(firstRes.body).toEqual({ data: { received: true } });

    // Slightly different whitespace in message and uppercase email: should still detect as duplicate
    const secondRes = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        ...payload,
        email: 'DUP@EXAMPLE.COM',
        message: '  This is   the exact   duplicate message   submitted twice  ',
        turnstileToken: 'token-2',
      });

    expect(secondRes.status).toBe(201);
    expect(secondRes.body).toEqual({ data: { received: true } });
    expect(secondRes.text).toBe(firstRes.text);

    // Only one lead was created in MongoDB
    expect(await Lead.countDocuments()).toBe(1);
    // Only one email notification was sent
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mockTransport.sentMessages.length).toBe(1);
  });

  it('success saves exactly the fields above and the stored document contains no raw IP string anywhere', async () => {
    const publishedService = await Service.create({
      title: 'Cloud Security Audit',
      slug: 'cloud-sec-audit',
      summary: 'Comprehensive audit of cloud infrastructure',
      category: 'security',
      group: new mongoose.Types.ObjectId(),
      overview: ['Audit overview paragraph.'],
      iconKey: 'shield-check',
      deliverables: ['Audit report', 'Remediation guide'],
      status: 'published',
      order: 1,
    });

    const mockVerifier = new MockCaptchaVerifier();
    const mockTransport = new MockEmailTransport();
    const app = createApp({
      env: { ...mockTestEnv, TRUST_PROXY_HOPS: 1 },
      captchaVerifier: mockVerifier,
      emailTransport: mockTransport,
    });

    const longUa = 'CustomAgent/' + 'A'.repeat(250);
    const clientIp = '203.0.113.195';

    const res = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('X-Forwarded-For', clientIp)
      .set('User-Agent', longUa)
      .set('Content-Type', 'application/json')
      .send({
        name: 'Alice Wonder',
        email: 'alice@wonderland.org',
        company: 'Wonderland Inc',
        phone: '+1 555 123 4567',
        interestCategory: 'security',
        serviceSlug: 'cloud-sec-audit',
        message: 'We need a comprehensive audit for our Kubernetes cluster',
        consent: true,
        turnstileToken: 'valid-turnstile-token',
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ data: { received: true } });

    const savedLead = await Lead.findOne({ email: 'alice@wonderland.org' });
    expect(savedLead).not.toBeNull();
    if (!savedLead) throw new Error('Unreachable');

    expect(savedLead.name).toBe('Alice Wonder');
    expect(savedLead.email).toBe('alice@wonderland.org');
    expect(savedLead.company).toBe('Wonderland Inc');
    expect(savedLead.phone).toBe('+1 555 123 4567');
    expect(savedLead.interestCategory).toBe('security');
    expect(savedLead.service?.toString()).toBe(publishedService._id.toString());
    expect(savedLead.serviceTitleSnapshot).toBe('Cloud Security Audit');
    expect(savedLead.message).toBe('We need a comprehensive audit for our Kubernetes cluster');
    expect(savedLead.status).toBe('new');
    expect(savedLead.notes).toEqual([]);

    // Consent assertion
    expect(savedLead.consent.accepted).toBe(true);
    expect(savedLead.consent.at).toBeInstanceOf(Date);
    expect(savedLead.consent.policyVersion).toBe(mockTestEnv.PRIVACY_POLICY_VERSION);

    // Source assertions
    expect(savedLead.source.page).toBe('/services/cloud-sec-audit');
    expect(savedLead.source.ipHash).toBe(hashIp(clientIp, mockTestEnv.IP_HASH_SALT));
    expect(savedLead.source.userAgent.length).toBeLessThanOrEqual(200);
    const hasControlChar = savedLead.source.userAgent
      .split('')
      .some((c) => {
        const code = c.charCodeAt(0);
        return code < 32 || code === 127;
      });
    expect(hasControlChar).toBe(false);

    // Retention expiry
    const expectedExpiry = computeLeadExpiresAt(savedLead.createdAt, mockTestEnv.LEAD_RETENTION_MONTHS);
    expect(Math.abs(savedLead.expiresAt.getTime() - expectedExpiry.getTime())).toBeLessThan(2000);

    // Stored document must contain NO raw IP string anywhere
    const rawDocJson = JSON.stringify(savedLead.toObject());
    expect(rawDocJson).not.toContain(clientIp);

    // Test a second submission without serviceSlug -> source.page is '/contact'
    const contactRes = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('X-Forwarded-For', '198.51.100.22')
      .set('Content-Type', 'application/json')
      .send({
        name: 'Bob General',
        email: 'bob@general.org',
        interestCategory: 'unsure',
        message: 'General inquiry from contact form without service selected',
        consent: true,
        turnstileToken: 'token-bob',
      });

    expect(contactRes.status).toBe(201);
    const bobLead = await Lead.findOne({ email: 'bob@general.org' });
    expect(bobLead).not.toBeNull();
    expect(bobLead?.source.page).toBe('/contact');
    expect(bobLead?.service).toBeNull();
    expect(bobLead?.serviceTitleSnapshot).toBeNull();
    expect(bobLead?.company).toBeNull();
    expect(bobLead?.phone).toBeNull();
  });

  it('extra fields such as status or role -> 400', async () => {
    const app = createApp({ env: mockTestEnv });

    const res = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        name: 'Eve Malicious',
        email: 'eve@target.com',
        interestCategory: 'security',
        message: 'Inquiry attempting field injection',
        consent: true,
        turnstileToken: 'token',
        status: 'qualified',
        role: 'admin',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
  });

  it('NoSQL operator payloads on every string field -> 400', async () => {
    const app = createApp({ env: mockTestEnv });

    const payloadFields = ['name', 'email', 'company', 'phone', 'serviceSlug', 'message', 'turnstileToken', 'website'];
    for (const field of payloadFields) {
      const res = await request(app)
        .post('/api/v1/public/leads')
        .set('Origin', mockTestEnv.WEB_ORIGIN)
        .set('Content-Type', 'application/json')
        .send({
          name: 'Valid Name',
          email: 'valid@example.com',
          interestCategory: 'security',
          message: 'Valid message meeting length requirement',
          consent: true,
          turnstileToken: 'valid-token',
          [field]: { $ne: 'anything' },
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    }
  });

  it('when Lead.create throws, the response is 500 INTERNAL and an immediate retry is NOT treated as a duplicate', async () => {
    const mockVerifier = new MockCaptchaVerifier();
    const mockTransport = new MockEmailTransport();
    const app = createApp({
      env: mockTestEnv,
      captchaVerifier: mockVerifier,
      emailTransport: mockTransport,
    });

    const payload = {
      name: 'Retry Customer',
      email: 'retry@example.com',
      interestCategory: 'ai' as const,
      message: 'Need help with AI model auditing and robustness',
      consent: true as const,
      turnstileToken: 'retry-token',
    };

    // Cause Lead.create to reject once
    const createSpy = vi.spyOn(Lead, 'create').mockRejectedValueOnce(new Error('Simulated database write failure'));

    const failRes = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send(payload);

    expect(failRes.status).toBe(500);
    expect(failRes.body.error.code).toBe(ErrorCodes.INTERNAL);

    // Restore Lead.create
    createSpy.mockRestore();

    // Immediate retry with the identical payload must NOT be blocked by duplicate detection
    const retryRes = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send(payload);

    expect(retryRes.status).toBe(201);
    expect(retryRes.body).toEqual({ data: { received: true } });

    expect(await Lead.countDocuments({ email: 'retry@example.com' })).toBe(1);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mockTransport.sentMessages.length).toBe(1);
  });

  it('when getClientIp throws after the claim, the response is 500 and the same lead is accepted when retried', async () => {
    const mockVerifier = new MockCaptchaVerifier();
    const mockTransport = new MockEmailTransport();
    const app = createApp({
      env: mockTestEnv,
      captchaVerifier: mockVerifier,
      emailTransport: mockTransport,
    });

    const payload = {
      name: 'Retry Customer IP',
      email: 'retry-ip@example.com',
      interestCategory: 'ai' as const,
      message: 'Need help with AI model auditing and robustness check',
      consent: true as const,
      turnstileToken: 'retry-token-ip',
    };

    let ipCallCount = 0;
    const ipSpy = vi.spyOn(clientIpModule, 'getClientIp').mockImplementation(() => {
      ipCallCount++;
      if (ipCallCount === 2) {
        throw new Error('Simulated client IP retrieval failure after claim');
      }
      return '127.0.0.1';
    });

    const failRes = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send(payload);

    expect(failRes.status).toBe(500);
    expect(failRes.body.error.code).toBe(ErrorCodes.INTERNAL);

    ipSpy.mockRestore();

    // Immediate retry with the identical payload must NOT be blocked by duplicate detection
    const retryRes = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send(payload);

    expect(retryRes.status).toBe(201);
    expect(retryRes.body).toEqual({ data: { received: true } });

    expect(await Lead.countDocuments({ email: 'retry-ip@example.com' })).toBe(1);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mockTransport.sentMessages.length).toBe(1);
  });

  it('when hashIp throws after the claim, the response is 500 and the same lead is accepted when retried', async () => {
    const mockVerifier = new MockCaptchaVerifier();
    const mockTransport = new MockEmailTransport();
    const app = createApp({
      env: mockTestEnv,
      captchaVerifier: mockVerifier,
      emailTransport: mockTransport,
    });

    const payload = {
      name: 'Retry Customer Hash',
      email: 'retry-hash@example.com',
      interestCategory: 'ai' as const,
      message: 'Need help with AI model auditing and robustness hash check',
      consent: true as const,
      turnstileToken: 'retry-token-hash',
    };

    const hashSpy = vi.spyOn(cryptoModule, 'hashIp').mockImplementationOnce(() => {
      throw new Error('Simulated hashIp failure');
    });

    const failRes = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send(payload);

    expect(failRes.status).toBe(500);
    expect(failRes.body.error.code).toBe(ErrorCodes.INTERNAL);

    hashSpy.mockRestore();

    // Immediate retry with the identical payload must NOT be blocked by duplicate detection
    const retryRes = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send(payload);

    expect(retryRes.status).toBe(201);
    expect(retryRes.body).toEqual({ data: { received: true } });

    expect(await Lead.countDocuments({ email: 'retry-hash@example.com' })).toBe(1);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mockTransport.sentMessages.length).toBe(1);
  });

  it('a transport failure does not change status or body', async () => {
    const mockVerifier = new MockCaptchaVerifier();
    const failingTransport: EmailTransport = {
      send: vi.fn().mockRejectedValue(new Error('Resend network down')),
    };
    const app = createApp({
      env: mockTestEnv,
      captchaVerifier: mockVerifier,
      emailTransport: failingTransport,
    });

    const res = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        name: 'Customer A',
        email: 'custA@example.com',
        interestCategory: 'security',
        message: 'Important security assessment needed quickly',
        consent: true,
        turnstileToken: 'tok',
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ data: { received: true } });
    expect(await Lead.countDocuments({ email: 'custA@example.com' })).toBe(1);
  });

  it('the notification goes to the Setting recipients or the env fallback', async () => {
    const mockVerifier = new MockCaptchaVerifier();
    const mockTransport = new MockEmailTransport();
    const app = createApp({
      env: mockTestEnv,
      captchaVerifier: mockVerifier,
      emailTransport: mockTransport,
    });

    // Case 1: No Setting present -> fallback to LEAD_NOTIFY_TO
    await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        name: 'Fallback Tester',
        email: 'fallback@example.com',
        interestCategory: 'security',
        message: 'Testing fallback notification recipient address',
        consent: true,
        turnstileToken: 'tok-1',
      });

    // Wait a tick for background async notification dispatch
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mockTransport.sentMessages.length).toBe(1);
    expect(mockTransport.sentMessages[0].to).toBe(mockTestEnv.LEAD_NOTIFY_TO);

    // Case 2: Setting present with two recipients
    await Setting.create({
      key: 'site.notifications',
      value: {
        leadRecipients: ['lead-admin1@site.com', 'lead-admin2@site.com'],
      },
    });

    mockTransport.sentMessages = [];

    await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        name: 'Setting Tester',
        email: 'setting@example.com',
        interestCategory: 'ai',
        message: 'Testing custom Setting notification recipients',
        consent: true,
        turnstileToken: 'tok-2',
      });

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mockTransport.sentMessages.length).toBe(2);
    const toAddresses = mockTransport.sentMessages.map((m) => m.to).sort();
    expect(toAddresses).toEqual(['lead-admin1@site.com', 'lead-admin2@site.com']);
  });

  it('log capture over a success run and a failure run contains no message text, email, phone, or token', async () => {
    const capturedLogs: unknown[] = [];
    const infoSpy = vi.spyOn(logger, 'info').mockImplementation((...args: unknown[]) => {
      capturedLogs.push(args);
      return logger;
    });
    const warnSpy = vi.spyOn(logger, 'warn').mockImplementation((...args: unknown[]) => {
      capturedLogs.push(args);
      return logger;
    });
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation((...args: unknown[]) => {
      capturedLogs.push(args);
      return logger;
    });

    const mockVerifier = new MockCaptchaVerifier();
    const mockTransport = new MockEmailTransport();
    const app = createApp({
      env: mockTestEnv,
      captchaVerifier: mockVerifier,
      emailTransport: mockTransport,
    });

    const sensitiveEmail = 'secret-visitor@privatemail.com';
    const sensitivePhone = '+1 555 888 9999';
    const sensitiveMessage = 'CONFIDENTIAL_MESSAGE_BODY_XYZ_12345';
    const sensitiveToken = 'TURNSTILE_SECRET_TOKEN_VALUE_777';

    // Success run
    await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        name: 'Private Visitor',
        email: sensitiveEmail,
        phone: sensitivePhone,
        interestCategory: 'security',
        message: sensitiveMessage,
        consent: true,
        turnstileToken: sensitiveToken,
      });

    // Failure run (e.g. invalid format)
    await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({
        name: 'A', // invalid
        email: sensitiveEmail,
        phone: sensitivePhone,
        interestCategory: 'security',
        message: sensitiveMessage,
        consent: true,
        turnstileToken: sensitiveToken,
      });

    infoSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();

    const allLogsString = JSON.stringify(capturedLogs);
    expect(allLogsString).not.toContain(sensitiveEmail);
    expect(allLogsString).not.toContain(sensitivePhone);
    expect(allLogsString).not.toContain(sensitiveMessage);
    expect(allLogsString).not.toContain(sensitiveToken);
  });

  it('preflight from WEB_ORIGIN works and a foreign origin gets 403', async () => {
    const app = createApp({ env: mockTestEnv });

    // Preflight from WEB_ORIGIN
    const preflightRes = await request(app)
      .options('/api/v1/public/leads')
      .set('Origin', mockTestEnv.WEB_ORIGIN)
      .set('Access-Control-Request-Method', 'POST');

    expect(preflightRes.status).toBe(204);
    expect(preflightRes.headers['access-control-allow-origin']).toBe(mockTestEnv.WEB_ORIGIN);

    // Foreign origin POST gets 403
    const foreignRes = await request(app)
      .post('/api/v1/public/leads')
      .set('Origin', 'https://attacker.com')
      .set('Content-Type', 'application/json')
      .send({
        name: 'Attacker',
        email: 'attacker@evil.com',
        interestCategory: 'security',
        message: 'Attack from disallowed origin',
        consent: true,
        turnstileToken: 'tok',
      });

    expect(foreignRes.status).toBe(403);
    expect(foreignRes.body.error.code).toBe(ErrorCodes.FORBIDDEN);
  });
});
