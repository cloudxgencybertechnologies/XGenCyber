import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ResendEmailTransport,
  LogEmailTransport,
  InMemoryEmailTransport,
  EmailTransportError,
  createTransportFromEnv,
} from '../services/transports/index.js';
import {
  mailer,
  MailerService,
  sanitizeMultilineForEmail,
  sanitizeForEmail,
  getSentEmails,
  clearSentEmails,
  type EmailMessage,
} from '../services/mailer.js';
import { logger } from '../lib/logger.js';
import { mockTestEnv } from './testEnv.js';
import type { ILead } from '../models/Lead.js';

describe('Milestone M5 — Email Transport & Mailer Refactor (ITEM C)', () => {
  beforeEach(() => {
    clearSentEmails();
  });

  it('preserves backward-compatible exports from mailer.ts', () => {
    expect(mailer).toBeDefined();
    expect(typeof sanitizeForEmail).toBe('function');
    expect(typeof getSentEmails).toBe('function');
  });

  it('ResendEmailTransport sends to URL with POST, exact 3 headers, and exact body fields', async () => {
    let capturedUrl = '';
    let capturedInit: RequestInit | undefined;

    const mockFetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      capturedUrl = url;
      capturedInit = init;
      return Promise.resolve(new Response(JSON.stringify({ id: 'res_123' }), { status: 200 }));
    });

    const transport = new ResendEmailTransport({
      apiKey: 're_123456789',
      from: 'noreply@company.com',
      timeoutMs: 3000,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    await transport.send({
      to: 'client@example.com',
      subject: 'Inquiry Confirmation',
      text: 'Thank you for contacting us.',
      replyTo: 'lead@example.com',
    });

    expect(capturedUrl).toBe('https://api.resend.com/emails');
    expect(capturedInit?.method).toBe('POST');

    // Headers check: exact 3 headers
    const headers = capturedInit?.headers as Record<string, string>;
    expect(headers).toBeDefined();
    expect(headers['Authorization']).toBe('Bearer re_123456789');
    expect(headers['Content-Type']).toBe('application/json');
    expect(headers['User-Agent']).toBe('site-api');
    expect(Object.keys(headers).sort()).toEqual(['Authorization', 'Content-Type', 'User-Agent'].sort());

    // Body check: exact body fields
    const parsedBody = JSON.parse(capturedInit?.body as string);
    expect(parsedBody).toEqual({
      from: 'noreply@company.com',
      to: ['client@example.com'],
      subject: 'Inquiry Confirmation',
      text: 'Thank you for contacting us.',
      reply_to: 'lead@example.com',
    });
  });

  it('a timeout surfaces as a failed send', async () => {
    const mockFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        if (init?.signal) {
          init.signal.addEventListener('abort', () => {
            const err = new Error('The operation was aborted');
            err.name = 'TimeoutError';
            reject(err);
          });
        }
      });
    });

    const transport = new ResendEmailTransport({
      apiKey: 're_test',
      from: 'noreply@company.com',
      timeoutMs: 10,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    await expect(
      transport.send({
        to: 'user@example.com',
        subject: 'Slow send',
        text: 'This should timeout',
      }),
    ).rejects.toThrow();
  });

  it('non-2xx maps to EmailTransportError carrying only statusCode and the provider error name', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          statusCode: 422,
          name: 'validation_error',
          message: 'The email address is invalid',
        }),
        { status: 422 },
      ),
    );

    const transport = new ResendEmailTransport({
      apiKey: 're_test',
      from: 'noreply@company.com',
      timeoutMs: 2000,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    try {
      await transport.send({
        to: 'invalid-email',
        subject: 'Test',
        text: 'Hello',
      });
      expect.fail('Should have thrown EmailTransportError');
    } catch (err) {
      expect(err).toBeInstanceOf(EmailTransportError);
      const emailErr = err as EmailTransportError;
      expect(emailErr.statusCode).toBe(422);
      expect(emailErr.providerErrorName).toBe('validation_error');
    }
  });

  it('logs from a failed send contain neither the API key nor any address', async () => {
    let capturedLogs = '';
    const spyError = vi.spyOn(logger, 'error').mockImplementation((...args: unknown[]) => {
      capturedLogs += JSON.stringify(args);
    });

    const testMailer = new MailerService({ nodeEnv: 'production' });
    const failingTransport = {
      send: vi.fn().mockRejectedValue(new EmailTransportError(403, 'restricted_api_key')),
    };
    testMailer.configure({ transport: failingTransport, fromEmail: 'from@domain.com' });

    await testMailer.sendSafe({
      to: 'secret_recipient@domain.com',
      subject: 'Security Alert Subject',
      text: 'Sensitive body text',
    });

    expect(capturedLogs).not.toContain('secret_recipient@domain.com');
    expect(capturedLogs).not.toContain('from@domain.com');
    expect(capturedLogs).not.toContain('re_');
    expect(capturedLogs).toContain('Security Alert Subject');

    spyError.mockRestore();
  });

  it('the production env selects Resend and the dev env selects log', () => {
    const prodEnv = {
      ...mockTestEnv,
      NODE_ENV: 'production' as const,
      EMAIL_TRANSPORT: 'resend' as const,
      EMAIL_PROVIDER_API_KEY: 'resend_secret_key_123',
    };
    const prodTransport = createTransportFromEnv(prodEnv);
    expect(prodTransport).toBeInstanceOf(ResendEmailTransport);

    const devEnv = {
      ...mockTestEnv,
      NODE_ENV: 'development' as const,
      EMAIL_TRANSPORT: 'log' as const,
    };
    const devTransport = createTransportFromEnv(devEnv);
    expect(devTransport).toBeInstanceOf(LogEmailTransport);
  });

  it('throws an error if EMAIL_TRANSPORT is resend and EMAIL_PROVIDER_API_KEY is missing', () => {
    const invalidEnv = {
      ...mockTestEnv,
      EMAIL_TRANSPORT: 'resend' as const,
      EMAIL_PROVIDER_API_KEY: undefined,
    };
    expect(() => createTransportFromEnv(invalidEnv)).toThrow(
      'EMAIL_PROVIDER_API_KEY is required when EMAIL_TRANSPORT is resend',
    );
  });

  it('sendLeadNotification content: labels, multiline message preserved, "\r\nBcc: x" neutralized, subject constant, no IP/ipHash/userAgent', async () => {
    const memoryTransport = new InMemoryEmailTransport([]);
    const testMailer = new MailerService({ nodeEnv: 'test' });
    testMailer.configure({ transport: memoryTransport, fromEmail: 'leads@company.com' });

    const sent: EmailMessage[] = [];
    vi.spyOn(memoryTransport, 'send').mockImplementation(async (msg) => {
      sent.push(msg);
    });

    const leadMock = {
      name: 'Alice Cooper\r\nBcc: victim@example.com',
      email: 'alice@example.com',
      company: 'Alice In Chains LLC',
      phone: '+1 555 123 4567',
      interestCategory: 'cybersecurity',
      service: null,
      serviceTitleSnapshot: 'Threat Assessment',
      message: 'Hello team,\n\nWe need an urgent assessment.\r\nRegards,\r\nAlice',
      consent: { accepted: true, at: new Date(), policyVersion: '2026.03' },
      status: 'new',
      notes: [],
      source: {
        page: '/services/threat-assessment',
        ipHash: 'secret_ip_hash_never_show',
        userAgent: 'Mozilla/5.0 Agent String',
      },
      expiresAt: new Date(),
    } as unknown as ILead;

    const recipients = ['admin1@company.com', 'admin2@company.com'];
    await testMailer.sendLeadNotification(leadMock, recipients);

    // One email per recipient
    expect(sent).toHaveLength(2);
    expect(sent[0]?.to).toBe('admin1@company.com');
    expect(sent[1]?.to).toBe('admin2@company.com');

    for (const msg of sent) {
      // Constant subject
      expect(msg.subject).toBe('New website enquiry');
      // replyTo = the lead's validated email
      expect(msg.replyTo).toBe('alice@example.com');

      const body = msg.text;
      // Labels
      expect(body).toContain('Name:');
      expect(body).toContain('Email:');
      expect(body).toContain('Company:');
      expect(body).toContain('Phone:');
      expect(body).toContain('Category:');
      expect(body).toContain('Service:');
      expect(body).toContain('Message:');

      // Multiline message preserved (\n kept)
      expect(body).toContain('Hello team,\n\nWe need an urgent assessment.');
      // \r is removed
      expect(body).not.toContain('\r');

      // "\r\nBcc: x" neutralized in the name field (no injected newline before Bcc)
      expect(body).toContain('Alice CooperBcc: victim@example.com');

      // The body NEVER contains raw IP, ipHash, or userAgent
      expect(body).not.toContain('secret_ip_hash_never_show');
      expect(body).not.toContain('Mozilla/5.0');
      expect(body).not.toContain('127.0.0.1');
    }
  });

  it('the in-memory transport still honors the 1000 cap', async () => {
    const list: EmailMessage[] = [];
    const transport = new InMemoryEmailTransport(list, 1000);

    for (let i = 0; i < 1100; i++) {
      await transport.send({
        to: `user${i}@example.com`,
        subject: `Msg ${i}`,
        text: `Body ${i}`,
      });
    }

    expect(list).toHaveLength(1000);
    expect(list[0]?.subject).toBe('Msg 100');
    expect(list[999]?.subject).toBe('Msg 1099');
  });

  it('sanitizeMultilineForEmail preserves \\n and strips \\r and other control characters', () => {
    const input = 'Line1\r\nLine2\x00\x08\x1b\x7fLine3\nEnd';
    const output = sanitizeMultilineForEmail(input);
    expect(output).toBe('Line1\nLine2Line3\nEnd');
  });
});
