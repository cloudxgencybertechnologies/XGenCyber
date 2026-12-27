import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mailer, MailerService, getSentEmails, clearSentEmails } from '../services/mailer.js';
import { logger } from '../lib/logger.js';

describe('ITEM F — Mailer sentEmails Memory Cap and Environment Isolation', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    clearSentEmails();
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    clearSentEmails();
  });

  it('with NODE_ENV=production, 2,000 sends leave sentEmails empty', async () => {
    process.env.NODE_ENV = 'production';
    for (let i = 0; i < 2000; i++) {
      await mailer.send({
        to: `user${i}@example.com`,
        subject: `Test Subject ${i}`,
        text: `Test Body ${i}`,
      });
    }

    expect(getSentEmails()).toHaveLength(0);
  });

  it('with NODE_ENV=test, sentEmails is capped at 1,000 entries', async () => {
    process.env.NODE_ENV = 'test';
    for (let i = 0; i < 2000; i++) {
      await mailer.send({
        to: `user${i}@example.com`,
        subject: `Test Subject ${i}`,
        text: `Test Body ${i}`,
      });
    }

    const recorded = getSentEmails();
    expect(recorded).toHaveLength(1000);
    // Verify it keeps the most recent 1,000 entries
    expect(recorded[recorded.length - 1]?.subject).toBe('Test Subject 1999');
    expect(recorded[0]?.subject).toBe('Test Subject 1000');
  });

  it('with NODE_ENV=production via constructor option, send failure logs only subject and recipient count without recipient address or leaky error properties', async () => {
    let capturedLog = '';
    const spyError = vi.spyOn(logger, 'error').mockImplementation((...args: unknown[]) => {
      capturedLog += JSON.stringify(args);
    });

    const prodMailer = new MailerService({ nodeEnv: 'production' });

    // Force send failure with extra properties attached to error
    const failureError = Object.assign(new Error('SMTP connection timed out'), {
      body: 'Sensitive email content for user@domain.com',
      recipient: 'user@domain.com',
    });
    vi.spyOn(prodMailer, 'send').mockRejectedValue(failureError);

    await prodMailer.sendSafe({
      to: 'target_recipient@example.com',
      subject: 'Security Alert: Password Changed',
      text: 'Sensitive body for target_recipient@example.com',
    });

    expect(spyError).toHaveBeenCalled();
    expect(capturedLog).not.toContain('@');
    expect(capturedLog).toContain('Security Alert: Password Changed');
    expect(capturedLog).toContain('SMTP connection timed out');

    spyError.mockRestore();
  });

  it('sendAdminInvite uses XGenCyber Technologies in subject and text body', async () => {
    vi.spyOn(mailer, 'sendToAllActiveAdminsSafe').mockResolvedValue(undefined);
    await mailer.sendAdminInvite({
      to: 'newadmin@example.com',
      name: 'Alice',
      inviteUrl: 'https://admin.example.com/invite?token=abc',
    });
    const sent = getSentEmails();
    const invite = sent.find((e) => e.to === 'newadmin@example.com');
    expect(invite).toBeDefined();
    expect(invite?.subject).toBe('XGenCyber Technologies Admin Panel Invitation');
    expect(invite?.text).toContain('access the XGenCyber Technologies administration panel');
  });
});
