import type { EmailMessage } from '../mailer.js';
import { recordSentEmail } from '../mailer.js';
import type { Env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';

export interface EmailTransport {
  send(message: EmailMessage): Promise<void>;
}

export class EmailTransportError extends Error {
  constructor(public statusCode: number, public providerErrorName: string) {
    super(`Email delivery failed: ${statusCode} ${providerErrorName}`);
    this.name = 'EmailTransportError';
  }
}

export function extractProviderErrorName(body: unknown): string {
  if (
    typeof body === 'object' &&
    body !== null &&
    'name' in body &&
    typeof (body as { name: unknown }).name === 'string'
  ) {
    return (body as { name: string }).name;
  }
  return 'UnknownError';
}

export interface ResendEmailTransportOptions {
  apiKey: string;
  from: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
}

export class ResendEmailTransport implements EmailTransport {
  private apiKey: string;
  private from: string;
  private timeoutMs: number;
  private fetchImpl: typeof fetch;

  constructor(options: ResendEmailTransportOptions) {
    this.apiKey = options.apiKey;
    this.from = options.from;
    this.timeoutMs = options.timeoutMs;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async send(message: EmailMessage): Promise<void> {
    const from = message.from || this.from;
    const body: Record<string, unknown> = {
      from,
      to: [message.to],
      subject: message.subject,
      text: message.text,
    };
    if (message.replyTo) {
      body.reply_to = message.replyTo;
    }

    const res = await this.fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'User-Agent': 'site-api',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!res.ok) {
      const respBody: unknown = await res.json().catch(() => null);
      throw new EmailTransportError(res.status, extractProviderErrorName(respBody));
    }
  }
}

export class LogEmailTransport implements EmailTransport {
  async send(message: EmailMessage): Promise<void> {
    logger.info(
      { subject: message.subject, recipientCount: 1 },
      'Mailer dispatched email',
    );
  }
}

export class InMemoryEmailTransport implements EmailTransport {
  constructor(private targetList?: EmailMessage[], private maxCap = 1000) {}

  async send(message: EmailMessage): Promise<void> {
    if (this.targetList) {
      if (this.targetList.length >= this.maxCap) {
        this.targetList.shift();
      }
      this.targetList.push({ ...message });
    } else {
      recordSentEmail(message);
    }
  }
}

export function createTransportFromEnv(env: Env): EmailTransport {
  if (env.EMAIL_TRANSPORT === 'resend') {
    if (!env.EMAIL_PROVIDER_API_KEY) {
      throw new Error('EMAIL_PROVIDER_API_KEY is required when EMAIL_TRANSPORT is resend');
    }
    return new ResendEmailTransport({
      apiKey: env.EMAIL_PROVIDER_API_KEY,
      from: env.EMAIL_FROM,
      timeoutMs: env.EMAIL_TIMEOUT_MS,
    });
  }
  if (env.EMAIL_TRANSPORT === 'memory') {
    return new InMemoryEmailTransport();
  }
  return new LogEmailTransport();
}
