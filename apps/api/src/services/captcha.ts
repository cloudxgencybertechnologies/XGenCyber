import { z } from 'zod';
import { logger } from '../lib/logger.js';

export interface CaptchaVerifier {
  verify(token: string): Promise<{ ok: true } | { ok: false }>;
}

export class CaptchaUnavailableError extends Error {
  constructor(message = 'CAPTCHA verification unavailable') {
    super(message);
    this.name = 'CaptchaUnavailableError';
  }
}

export interface CloudflareCaptchaVerifierOptions {
  secretKey: string;
  timeoutMs: number;
  nodeEnv: string;
  webOrigin: string;
  fetchImpl?: typeof fetch;
}

const TurnstileResponseSchema = z.object({
  success: z.boolean(),
  hostname: z.string().optional(),
  'error-codes': z.array(z.string()).optional(),
});

export class CloudflareCaptchaVerifier implements CaptchaVerifier {
  private secretKey: string;
  private timeoutMs: number;
  private nodeEnv: string;
  private webOrigin: string;
  private fetchImpl: typeof fetch;

  constructor(options: CloudflareCaptchaVerifierOptions) {
    this.secretKey = options.secretKey;
    this.timeoutMs = options.timeoutMs;
    this.nodeEnv = options.nodeEnv;
    this.webOrigin = options.webOrigin;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async verify(token: string): Promise<{ ok: true } | { ok: false }> {
    let res: Response;
    try {
      res = await this.fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          secret: this.secretKey,
          response: token,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err: unknown) {
      logger.error(
        { err: err instanceof Error ? { name: err.name, message: err.message } : String(err) },
        'Failed to reach CAPTCHA verification service',
      );
      throw new CaptchaUnavailableError('CAPTCHA verification request failed or timed out');
    }

    let rawBody: unknown;
    try {
      rawBody = await res.json();
    } catch {
      throw new CaptchaUnavailableError('Failed to parse CAPTCHA response JSON');
    }

    const parsed = TurnstileResponseSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new CaptchaUnavailableError('Invalid CAPTCHA response structure');
    }

    const data = parsed.data;

    if (data.success) {
      if (this.nodeEnv === 'production') {
        const expectedHostname = new URL(this.webOrigin).hostname;
        if (data.hostname === expectedHostname) {
          return { ok: true };
        }
        return { ok: false };
      }
      return { ok: true };
    }

    const codes = data['error-codes'] ?? [];
    const unavailableCodes = [
      'missing-input-secret',
      'invalid-input-secret',
      'internal-error',
      'bad-request',
    ];
    const isUnavailable = codes.some((code) => unavailableCodes.includes(code));

    if (isUnavailable) {
      logger.error({ errorCodes: codes }, 'Turnstile verification reported provider error');
      throw new CaptchaUnavailableError('CAPTCHA provider error');
    }

    return { ok: false };
  }
}
