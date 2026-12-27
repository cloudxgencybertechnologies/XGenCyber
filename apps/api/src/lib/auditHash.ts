import crypto from 'node:crypto';

/**
 * Computes a domain-separated HMAC-SHA256 hash of a lead email for audit logging (D6, SEC-071).
 * Never log or store plaintext lead emails in audit logs.
 */
export function hashLeadEmailForAudit(email: string, salt: string): string {
  const normalized = email.trim().toLowerCase();
  return crypto
    .createHmac('sha256', salt)
    .update(`lead-email|${normalized}`)
    .digest('hex');
}
