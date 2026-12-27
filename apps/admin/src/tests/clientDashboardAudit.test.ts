import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getDashboard,
  listAuditLogs,
  DashboardResponseSchema,
  AuditLogsResponseSchema,
} from '../api/client.js';

describe('Admin API Client: Dashboard & Audit Contracts', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

    it('contract: GET /admin/dashboard validates exact real body (dashboard.ts)', async () => {
      // Exact body returned by apps/api/src/routes/admin/dashboard.ts lines 39-53
      const realBody = {
        data: {
          newLeads: 5,
          leadsLast30Days: 18,
          servicesByStatus: {
            published: 8,
            draft: 2,
          },
          recentAudit: [
            {
              action: 'service.create',
              entityType: 'Service',
              at: new Date('2026-10-14T10:00:00.000Z').toISOString(),
            },
            {
              action: 'auth.mfa_success',
              entityType: 'User',
              at: new Date('2026-10-14T09:30:00.000Z').toISOString(),
            },
          ],
        },
      };

      const parsed = DashboardResponseSchema.safeParse(realBody);
      expect(parsed.success).toBe(true);

      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const res = await getDashboard();
      expect(res.data.newLeads).toBe(5);
      expect(res.data.leadsLast30Days).toBe(18);
      expect(res.data.servicesByStatus.published).toBe(8);
      expect(res.data.servicesByStatus.draft).toBe(2);
      expect(res.data.recentAudit).toHaveLength(2);
      expect(res.data.recentAudit[0]?.action).toBe('service.create');
      expect(res.data.recentAudit[0]?.entityType).toBe('Service');
      expect(res.data.recentAudit[0]?.at).toBeInstanceOf(Date);
    });

    it('contract: GET /admin/audit-logs validates exact real body (auditLogs.ts)', async () => {
      // Exact body returned by apps/api/src/routes/admin/auditLogs.ts lines 66-73
      const realBody = {
        data: [
          {
            id: '64f1a2b3c4d5e6f7a8b9c0d1',
            action: 'lead.status',
            entityType: 'Lead',
            entityId: '64f1a2b3c4d5e6f7a8b9c0d2',
            actor: '64f1a2b3c4d5e6f7a8b9c0d0',
            changes: [
              {
                field: 'status',
                from: 'new',
                to: 'contacted',
              },
            ],
            at: new Date('2026-10-14T11:00:00.000Z').toISOString(),
          },
          {
            id: '64f1a2b3c4d5e6f7a8b9c0d3',
            action: 'admin.unlock',
            entityType: 'User',
            entityId: '64f1a2b3c4d5e6f7a8b9c0d4',
            actor: null,
            changes: [],
            at: new Date('2026-10-14T10:15:00.000Z').toISOString(),
          },
        ],
        meta: {
          total: 42,
          page: 1,
          limit: 20,
        },
      };

      const parsed = AuditLogsResponseSchema.safeParse(realBody);
      expect(parsed.success).toBe(true);

      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const res = await listAuditLogs({ entityType: 'Lead', page: 1, limit: 20 });
      expect(res.data).toHaveLength(2);
      expect(res.meta.total).toBe(42);
      expect(res.meta.page).toBe(1);
      expect(res.meta.limit).toBe(20);
      expect(res.data[0]?.action).toBe('lead.status');
      expect(res.data[0]?.changes[0]?.field).toBe('status');
      expect(res.data[1]?.actor).toBeNull();
      expect(res.data[0]?.at).toBeInstanceOf(Date);
    });

    it('listAuditLogs serializes query parameters into URL search string', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: [], meta: { total: 0, page: 2, limit: 10 } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      await listAuditLogs({
        entityType: 'Service',
        actor: '64f1a2b3c4d5e6f7a8b9c0d1',
        from: new Date('2026-10-01T00:00:00.000Z'),
        to: new Date('2026-10-10T23:59:59.000Z'),
        page: 2,
        limit: 10,
      });

      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      const url = call[0];
      expect(url).toContain('entityType=Service');
      expect(url).toContain('actor=64f1a2b3c4d5e6f7a8b9c0d1');
      expect(url).toContain('from=2026-10-01T00%3A00%3A00.000Z');
      expect(url).toContain('to=2026-10-10T23%3A59%3A59.000Z');
      expect(url).toContain('page=2');
      expect(url).toContain('limit=10');
    });

});
