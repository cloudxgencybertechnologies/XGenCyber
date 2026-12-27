import { logger } from '../lib/logger.js';
import { User } from '../models/User.js';
import type { EmailTransport } from './transports/index.js';

export const COMPANY_NAME = 'XGenCyber Technologies';

export interface EmailMessage {
  to: string;
  from?: string;
  subject: string;
  text: string;
  replyTo?: string;
}

const sentEmails: EmailMessage[] = [];

export function getSentEmails(): EmailMessage[] {
  return [...sentEmails];
}

export function clearSentEmails(): void {
  sentEmails.length = 0;
}

export function recordSentEmail(message: EmailMessage): void {
  if (sentEmails.length >= 1000) {
    sentEmails.shift();
  }
  sentEmails.push({ ...message });
}

export interface MailerServiceOptions {
  fromEmail?: string;
  nodeEnv?: string;
}

export interface MailerConfigureOptions {
  transport: EmailTransport;
  fromEmail?: string;
}

export function sanitizeForEmail(val: string): string {
  return val
    .split('')
    .filter((c) => {
      const code = c.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('');
}

export function sanitizeMultilineForEmail(val: string): string {
  return val
    .split('')
    .filter((c) => {
      const code = c.charCodeAt(0);
      return (code >= 32 && code !== 127) || code === 10;
    })
    .join('');
}

export interface LeadNotificationData {
  name: string;
  email: string;
  company?: string | null;
  phone?: string | null;
  interestCategory: string;
  serviceTitleSnapshot?: string | null;
  message: string;
}

export class MailerService {
  private fromEmail: string;
  private explicitNodeEnv?: string;
  private transport?: EmailTransport;

  constructor(options?: MailerServiceOptions) {
    this.fromEmail = options?.fromEmail || 'security@company.local';
    this.explicitNodeEnv = options?.nodeEnv;
  }

  public get nodeEnv(): string {
    return this.explicitNodeEnv ?? process.env.NODE_ENV ?? 'development';
  }

  configure(options: MailerConfigureOptions): void {
    this.transport = options.transport;
    if (options.fromEmail) {
      this.fromEmail = options.fromEmail;
    }
  }

  async send(message: EmailMessage): Promise<void> {
    const fullMessage: EmailMessage = {
      from: message.from || this.fromEmail,
      to: message.to,
      subject: message.subject,
      text: message.text,
      ...(message.replyTo ? { replyTo: message.replyTo } : {}),
    };

    if (this.transport) {
      await this.transport.send(fullMessage);
      return;
    }

    if (this.nodeEnv === 'test') {
      if (sentEmails.length >= 1000) {
        sentEmails.shift();
      }
      sentEmails.push(fullMessage);
      logger.info(
        { to: fullMessage.to, subject: fullMessage.subject },
        'Mailer dispatched email',
      );
    } else {
      logger.info(
        { subject: fullMessage.subject, recipientCount: 1 },
        'Mailer dispatched email',
      );
    }
  }

  async sendToAllActiveAdminsSafe(subject: string, text: string): Promise<void> {
    try {
      const admins = await User.find({ role: 'admin', isActive: true }, { email: 1 }).lean();
      if (admins.length === 0) {
        logger.error('No active admins found to receive security alert');
      }
      for (const admin of admins) {
        void this.sendSafe({ to: admin.email, subject, text });
      }
    } catch (err) {
      logger.error({ err }, 'Failed to load alert recipients');
    }
  }

  // Wraps a single email send in a try/catch so it doesn't block HTTP responses on failure
  async sendSafe(message: EmailMessage): Promise<void> {
    try {
      await this.send(message);
    } catch (err: unknown) {
      if (this.nodeEnv === 'test') {
        logger.error({ err, to: message.to }, 'Failed to send email');
      } else {
        const errorDetails =
          err instanceof Error
            ? { message: err.message, name: err.name }
            : { message: String(err), name: 'Error' };
        logger.error(
          {
            err: errorDetails,
            subject: message.subject,
            recipientCount: 1,
          },
          'Failed to send email',
        );
      }
    }
  }

  async sendLeadNotification(lead: LeadNotificationData, recipients: string[]): Promise<void> {
    const safeName = sanitizeForEmail(lead.name);
    const safeEmail = sanitizeForEmail(lead.email);
    const safeCompany = lead.company ? sanitizeForEmail(lead.company) : 'Not provided';
    const safePhone = lead.phone ? sanitizeForEmail(lead.phone) : 'Not provided';
    const safeCategory = sanitizeForEmail(lead.interestCategory);
    const safeService = lead.serviceTitleSnapshot ? sanitizeForEmail(lead.serviceTitleSnapshot) : 'None';
    const safeMessage = sanitizeMultilineForEmail(lead.message);

    const bodyText = [
      'New website enquiry details:',
      `Name: ${safeName}`,
      `Email: ${safeEmail}`,
      `Company: ${safeCompany}`,
      `Phone: ${safePhone}`,
      `Category: ${safeCategory}`,
      `Service: ${safeService}`,
      '',
      'Message:',
      safeMessage,
    ].join('\n');

    const subject = 'New website enquiry';

    await Promise.all(
      recipients.map((recipient) =>
        this.sendSafe({
          to: recipient,
          subject,
          text: bodyText,
          replyTo: safeEmail,
        }),
      ),
    );
  }

  async sendAdminInvite(options: { to: string; name: string; inviteUrl: string }): Promise<void> {
    const safeName = sanitizeForEmail(options.name);
    const safeTo = sanitizeForEmail(options.to);
    const p1 = this.sendSafe({
      to: options.to,
      subject: `${COMPANY_NAME} Admin Panel Invitation`,
      text: `Hello ${safeName},\n\nYou have been invited to access the ${COMPANY_NAME} administration panel.\nPlease complete your registration and MFA enrollment using the link below:\n\n${options.inviteUrl}\n\nThis single-use invitation link expires in 24 hours.`,
    });
    const p2 = this.sendToAllActiveAdminsSafe(
      'Security Alert: New Admin Invited',
      `An invitation was sent to ${safeTo} to join the administration panel.`
    );
    await Promise.all([p1, p2]);
  }

  async sendMfaResetAlert(options: { targetEmail: string }): Promise<void> {
    const safeEmail = sanitizeForEmail(options.targetEmail);
    await this.sendToAllActiveAdminsSafe(
      'Security Alert: Multi-Factor Authentication Reset',
      `The Multi-Factor Authentication (MFA) credentials for the admin account ${safeEmail} have been reset.`
    );
  }

  async sendPasswordChangedAlert(options: { targetEmail: string }): Promise<void> {
    const safeEmail = sanitizeForEmail(options.targetEmail);
    await this.sendToAllActiveAdminsSafe(
      'Security Alert: Password Changed',
      `The password for the administrative account ${safeEmail} was successfully updated.`
    );
  }

  async sendRecoveryCodeUsedAlert(options: { targetEmail: string }): Promise<void> {
    const safeEmail = sanitizeForEmail(options.targetEmail);
    await this.sendToAllActiveAdminsSafe(
      'Security Alert: MFA Recovery Code Used',
      `A one-time recovery code was used to authenticate into the administrative account ${safeEmail}.`
    );
  }

  async sendFailedLoginCeilingAlert(options: { targetEmail: string }): Promise<void> {
    const safeEmail = sanitizeForEmail(options.targetEmail);
    await this.sendToAllActiveAdminsSafe(
      'Security Alert: Excessive Failed Login Attempts',
      `We detected 10 or more failed login attempts on the account ${safeEmail} within the past hour.`
    );
  }

  async sendMfaFailureAlert(options: { targetEmail: string }): Promise<void> {
    const safeEmail = sanitizeForEmail(options.targetEmail);
    await this.sendToAllActiveAdminsSafe(
      'Security Alert: Consecutive MFA Verification Failures',
      `Multiple consecutive MFA verification failures have been recorded on the account ${safeEmail}.`
    );
  }
}

export const mailer = new MailerService();
