import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { Types } from 'mongoose';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { User, type UserDocument } from '../models/User.js';
import { Session } from '../models/Session.js';
import { Lead } from '../models/Lead.js';
import { AuditLog } from '../models/AuditLog.js';
import { LoginThrottle } from '../models/LoginThrottle.js';
import { createSession } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { escapeCsvCell, LEAD_EXPORT_COLUMNS } from '../lib/csv.js';

/**
 * Minimal RFC 4180 CSV parser for testing round-trip serialization.
 */
function parseRfc4180Csv(csvText: string): string[][] {
  const text = csvText.startsWith('\uFEFF') ? csvText.slice(1) : csvText;
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          currentCell += '"';
          i += 2;
          continue;
        } else {
          inQuotes = false;
          i++;
          continue;
        }
      } else {
        currentCell += char;
        i++;
        continue;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
        i++;
        continue;
      } else if (char === ',') {
        currentRow.push(currentCell);
        currentCell = '';
        i++;
        continue;
      } else if (char === '\r' && i + 1 < text.length && text[i + 1] === '\n') {
        currentRow.push(currentCell);
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
        i += 2;
        continue;
      } else if (char === '\n') {
        currentRow.push(currentCell);
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
        i++;
        continue;
      } else {
        currentCell += char;
        i++;
        continue;
      }
    }
  }

  if (currentRow.length > 0 || currentCell.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }

  return rows;
}

describe('ITEM G: CSV Neutralization (escapeCsvCell) and Leads Export Route', () => {
  describe('D4: Pure escapeCsvCell Unit & Property Tests', () => {
    it('satisfies all 20 explicit test vectors from Decision D4', () => {
      // 1. =SUM(A1) -> '=SUM(A1)
      expect(escapeCsvCell('=SUM(A1)')).toBe("'=SUM(A1)");

      // 2. +1 -> '+1 (typo corrected per D4)
      expect(escapeCsvCell('+1')).toBe("'+1");

      // 3. -1 -> '-1
      expect(escapeCsvCell('-1')).toBe("'-1");

      // 4. @x -> '@x
      expect(escapeCsvCell('@x')).toBe("'@x");

      // 5. \t=1 -> '\t=1 (starts with TAB, no quotes needed since no quote/comma/CR/LF)
      expect(escapeCsvCell('\t=1')).toBe("'\t=1");

      // 6. \r=1 -> "\"'\r=1\"" (contains CR, wrapped in RFC 4180 quotes)
      expect(escapeCsvCell('\r=1')).toBe("\"'\r=1\"");

      // 7. " =1" -> "' =1" (leading space stripped in probe, probe starts with =, prefix original)
      expect(escapeCsvCell(' =1')).toBe("' =1");

      // 8. \u200B=1 -> '\u200B=1
      expect(escapeCsvCell('\u200B=1')).toBe("'\u200B=1");

      // 9. \uFEFF=1 -> '\uFEFF=1
      expect(escapeCsvCell('\uFEFF=1')).toBe("'\uFEFF=1");

      // 10. '=1 -> '=1 (already starts with apostrophe, not a trigger)
      expect(escapeCsvCell("'=1")).toBe("'=1");

      // 11. normal -> normal
      expect(escapeCsvCell('normal')).toBe('normal');

      // 12. a,b -> "a,b"
      expect(escapeCsvCell('a,b')).toBe('"a,b"');

      // 13. say "hi" -> "say ""hi"""
      expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');

      // 14. line1\nline2 -> "line1\nline2"
      expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"');

      // 15. "" -> ""
      expect(escapeCsvCell('')).toBe('');

      // 16. - -> '-
      expect(escapeCsvCell('-')).toBe("'-");

      // 17. = -> '=
      expect(escapeCsvCell('=')).toBe("'=");

      // 18. 2000-char message with leading = -> prefixed and quoted correctly
      const longMessage = '=' + 'a,b"c\n'.repeat(250);
      const escapedLong = escapeCsvCell(longMessage);
      expect(escapedLong.startsWith('"\'=')).toBe(true);
      expect(escapedLong.endsWith('"')).toBe(true);

      // 19. Date -> formatted as ISO string
      const testDate = new Date('2026-10-10T12:00:00.000Z');
      expect(escapeCsvCell(testDate)).toBe('2026-10-10T12:00:00.000Z');

      // 20. Numbers: 5 -> "5", -5 -> "'-5" (numbers become text for safety)
      expect(escapeCsvCell(5)).toBe('5');
      expect(escapeCsvCell(-5)).toBe("'-5");
      expect(escapeCsvCell(null)).toBe('');
      expect(escapeCsvCell(undefined)).toBe('');
    });

    it('property test: output never starts with a trigger character after stripping optional quotes', () => {
      const triggers = ['=', '+', '-', '@', '\t', '\r', ' '];
      const chars = ['a', 'b', '1', ',', '"', '\n', '\u200B', '\uFEFF'];

      for (let i = 0; i < 200; i++) {
        const lead = triggers[Math.floor(Math.random() * triggers.length)];
        let body = '';
        for (let j = 0; j < 20; j++) {
          body += chars[Math.floor(Math.random() * chars.length)];
        }
        const candidate = lead + body;
        const cell = escapeCsvCell(candidate);

        // Strip optional surrounding RFC 4180 quotes
        let unwrapped = cell;
        if (unwrapped.startsWith('"') && unwrapped.endsWith('"') && unwrapped.length >= 2) {
          unwrapped = unwrapped.slice(1, -1);
        }

        // The first character of unwrapped must NOT be a dangerous formula trigger (=, +, -, @)
        let idx = 0;
        while (idx < unwrapped.length) {
          const char = unwrapped[idx]!;
          const code = unwrapped.charCodeAt(idx);
          const isIgnored =
            /\s/.test(char) ||
            (code >= 0 && code <= 31) ||
            code === 127 ||
            code === 0x00ad ||
            code === 0x200b ||
            code === 0x200c ||
            code === 0x200d ||
            code === 0x2060 ||
            code === 0xfeff;
          if (!isIgnored) break;
          idx++;
        }
        const probe = unwrapped.slice(idx);
        if (probe.length > 0) {
          expect(['=', '+', '-', '@']).not.toContain(probe[0]);
        }
      }
    });
  });

  describe('D5: GET /admin/leads/export.csv Endpoint', () => {
    let dbHandle: TestDatabaseHandle;
    const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1 };
    let app: Express;
    const cookieName = getSessionCookieName(testEnv);
    const adminOrigin = testEnv.ADMIN_ORIGIN;

    let activeAdminUser: UserDocument;
    let authCookie: string;

    beforeAll(async () => {
      dbHandle = await connectTestDatabase();
      await User.createIndexes();
      await Session.createIndexes();
      await Lead.createIndexes();
      await AuditLog.createIndexes();
      await LoginThrottle.createIndexes();
    });

    afterAll(async () => {
      await dbHandle.dropAndClose();
    });

    beforeEach(async () => {
      app = createApp({ env: testEnv });
      await User.deleteMany({});
      await Session.deleteMany({});
      await Lead.deleteMany({});
      await LoginThrottle.deleteMany({});
      await dbHandle.connection.collection('auditlogs').deleteMany({});

      activeAdminUser = await User.create({
        email: 'admin@example.com',
        name: 'Admin Tester',
        role: 'admin',
        passwordHash: 'dummyhash',
        isActive: true,
        mfa: { enabled: true, secretEnc: 'enc' },
      });

      const sessionRes = await createSession({
        userId: activeAdminUser._id as Types.ObjectId,
        stage: 'authenticated',
        ipHash: 'ip-hash',
        userAgent: 'TestAgent',
      });

      authCookie = `${cookieName}=${sessionRes.sessionToken}`;
    });

    it('enforces 401 unauthenticated and 403 pending_mfa on export route', async () => {
      // 1. Unauthenticated
      const unauth = await request(app)
        .get('/api/v1/admin/leads/export.csv')
        .set('Origin', adminOrigin);
      expect(unauth.status).toBe(401);
      expect(unauth.body.error.code).toBe(ErrorCodes.UNAUTHENTICATED);

      // 2. Pending MFA session
      const { sessionToken: pendingToken } = await createSession({
        userId: activeAdminUser._id as Types.ObjectId,
        stage: 'pending_mfa',
        ipHash: 'ip-hash',
        userAgent: 'TestAgent',
      });
      const pendingCookie = `${cookieName}=${pendingToken}`;

      const pendingRes = await request(app)
        .get('/api/v1/admin/leads/export.csv')
        .set('Origin', adminOrigin)
        .set('Cookie', pendingCookie);
      expect(pendingRes.status).toBe(403);
      expect(pendingRes.body.error.code).toBe(ErrorCodes.MFA_REQUIRED);
    });

    it('rate limits on the 6th call (5 per 10min) -> 429', async () => {
      // Calls 1 to 5 succeed
      for (let i = 0; i < 5; i++) {
        const res = await request(app)
          .get('/api/v1/admin/leads/export.csv')
          .set('Origin', adminOrigin)
          .set('Cookie', authCookie);
        expect(res.status).toBe(200);
      }

      // 6th call hits rate limit -> 429
      const sixth = await request(app)
        .get('/api/v1/admin/leads/export.csv')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie);
      expect(sixth.status).toBe(429);
      expect(sixth.body.error.code).toBe(ErrorCodes.RATE_LIMITED);
      expect(sixth.headers['retry-after']).toBeDefined();
    });

    it('exports CSV with BOM, correct headers, neutralized formulas, and round-trips via RFC 4180 parser', async () => {
      // Create lead with formula injections in multiple text fields and multi-line message
      const lead = await Lead.create({
        name: '=cmd|/c calc!A0',
        email: 'attacker@evil.com',
        company: '+TechCorp, Inc.',
        phone: '-12345678',
        interestCategory: 'security',
        serviceTitleSnapshot: '@ServiceTitle',
        message: 'Hello world\nThis is a multiline message with "quotes" and , commas.\n=1+1',
        consent: { accepted: true, at: new Date('2026-10-10T10:00:00.000Z'), policyVersion: '1.0' },
        source: { page: '/services/cybersecurity', ipHash: 'secret-ip', userAgent: 'BadAgent' },
        status: 'new',
        revision: 0,
        notes: [{ authorId: activeAdminUser._id, text: 'Confidential lead note', at: new Date() }],
        expiresAt: new Date(Date.now() + 100000),
      });

      const res = await request(app)
        .get('/api/v1/admin/leads/export.csv')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie);

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.headers['content-disposition']).toContain('attachment; filename="leads-export.csv"');
      expect(res.headers['cache-control']).toBe('no-store');

      const csvContent = res.text;

      // 1. Starts with UTF-8 BOM
      expect(csvContent.charCodeAt(0)).toBe(0xFEFF);

      // 2. Parse CSV
      const rows = parseRfc4180Csv(csvContent);
      expect(rows.length).toBe(2); // Header row + 1 data row

      // Header row matches LEAD_EXPORT_COLUMNS exactly
      expect(rows[0]).toEqual([...LEAD_EXPORT_COLUMNS]);

      // Verify no confidential columns
      expect(rows[0]).not.toContain('notes');
      expect(rows[0]).not.toContain('ipHash');
      expect(rows[0]).not.toContain('userAgent');

      // Verify data row
      const dataRow = rows[1];
      expect(dataRow[0]).toBe(String(lead._id));
      expect(dataRow[2]).toBe("'=cmd|/c calc!A0"); // Neutralized with apostrophe!
      expect(dataRow[4]).toBe("'+TechCorp, Inc."); // Neutralized!
      expect(dataRow[5]).toBe("'-12345678"); // Neutralized!
      expect(dataRow[7]).toBe("'@ServiceTitle"); // Neutralized!
      expect(dataRow[9]).toContain('multiline message with "quotes" and , commas.');

      // Plaintext secret notes and ipHash must NOT be in the export
      expect(csvContent).not.toContain('Confidential lead note');
      expect(csvContent).not.toContain('secret-ip');
    });

    it('records an audit entry with row count and filters used, never personal data', async () => {
      await Lead.create({
        name: 'Lead For Audit',
        email: 'lead-audit@example.com',
        interestCategory: 'ai',
        message: 'Inquiry message',
        consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
        source: { page: '/contact', ipHash: 'ip', userAgent: 'agent' },
        status: 'new',
        revision: 0,
        expiresAt: new Date(Date.now() + 100000),
      });

      const res = await request(app)
        .get('/api/v1/admin/leads/export.csv?status=new')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie);

      expect(res.status).toBe(200);

      const auditLog = await AuditLog.findOne({
        entityType: 'Lead',
        action: 'lead.export',
      });
      expect(auditLog).not.toBeNull();
      expect(String(auditLog!.actor)).toBe(String(activeAdminUser._id));

      const logJson = JSON.stringify(auditLog);
      // No personal data in audit log
      expect(logJson).not.toContain('lead-audit@example.com');
      expect(logJson).not.toContain('Lead For Audit');

      // Contains rowCount and filters
      expect(auditLog!.changes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'export',
            to: expect.objectContaining({
              rowCount: 1,
              status: 'completed',
            }),
          }),
        ]),
      );
    });
  });
});
