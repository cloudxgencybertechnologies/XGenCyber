import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  listTeam,
  createTeamMember,
  updateTeamMember,
  deleteTeamMember,
  setCachedCsrfToken,
  ListTeamResponseSchema,
  TeamMemberDetailResponseSchema,
  type TeamMember,
} from '../api/client.js';

describe('Admin API Client: Team (ITEM C, D1)', () => {
  const originalFetch = globalThis.fetch;

  // Real mapper output body produced by toAdminTeamMember (mappers.ts:343-357)
  const realTeamMember: TeamMember = {
    id: '64f1a2b3c4d5e6f7a8b9c0d3',
    name: 'Alice Smith',
    roleTitle: 'Principal Security Consultant',
    bio: 'Over 15 years experience in penetration testing and offensive security.',
    credentials: ['CISSP', 'OSCP', 'CRTE'],
    initials: 'AS',
    order: 0,
    status: 'draft',
    revision: 0,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-02T00:00:00.000Z'),
  };

  // Wire format (JSON stringified) as returned over HTTP
  const wireTeamMember = {
    id: '64f1a2b3c4d5e6f7a8b9c0d3',
    name: 'Alice Smith',
    roleTitle: 'Principal Security Consultant',
    bio: 'Over 15 years experience in penetration testing and offensive security.',
    credentials: ['CISSP', 'OSCP', 'CRTE'],
    initials: 'AS',
    order: 0,
    status: 'draft',
    revision: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  };

  beforeEach(() => {
    setCachedCsrfToken(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('Contract and Strict Schema Validation', () => {
    it('parses real toAdminTeamMember response body strictly', () => {
      const parsed = TeamMemberDetailResponseSchema.parse({ data: wireTeamMember });
      expect(parsed.data.id).toBe(wireTeamMember.id);
      expect(parsed.data.name).toBe(wireTeamMember.name);
      expect(parsed.data.initials).toBe('AS');
      expect(parsed.data.createdAt).toBeInstanceOf(Date);

      // Verify TypeScript contract matches TeamMember type
      const typedMember: TeamMember = parsed.data;
      expect(typedMember.id).toBe(realTeamMember.id);
    });

    it('fails when extra unexpected keys are present in detail response', () => {
      expect(() =>
        TeamMemberDetailResponseSchema.parse({
          data: { ...wireTeamMember, unexpectedKey: 'bad' },
        }),
      ).toThrow();
    });

    it('fails when extra unexpected keys are present at root of list response', () => {
      expect(() =>
        ListTeamResponseSchema.parse({
          data: [wireTeamMember],
          unexpectedMeta: true,
        }),
      ).toThrow();
    });
  });

  describe('listTeam', () => {
    it('fetches team list from /api/v1/admin/team', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: [wireTeamMember],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      globalThis.fetch = mockFetch;

      const res = await listTeam();
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/team');
      expect(call[1].method).toBe('GET');
      expect(res.data).toHaveLength(1);
      expect(res.data[0]?.name).toBe('Alice Smith');
      expect(res.data[0]?.initials).toBe('AS');
    });
  });

  describe('createTeamMember', () => {
    it('sends POST /api/v1/admin/team without initials, returns created member and revision', async () => {
      setCachedCsrfToken('test-csrf-token');
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ data: wireTeamMember }),
          {
            status: 201,
            headers: {
              'Content-Type': 'application/json',
              ETag: '"0"',
            },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      const payload = {
        name: 'Alice Smith',
        roleTitle: 'Principal Security Consultant',
        bio: 'Over 15 years experience in penetration testing and offensive security.',
        credentials: ['CISSP', 'OSCP', 'CRTE'],
        order: 0,
        status: 'draft' as const,
      };

      const res = await createTeamMember(payload);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/team');
      expect(call[1].method).toBe('POST');

      const parsedBody = JSON.parse(call[1].body as string);
      expect(parsedBody).toEqual(payload);
      // Verify initials is NEVER sent
      expect(parsedBody.initials).toBeUndefined();
      expect(res.etag).toBe(0);
      expect(res.revision).toBe(0);
      expect(res.data.name).toBe('Alice Smith');
    });

    it('validates client-side before sending and rejects invalid payloads', async () => {
      const mockFetch = vi.fn();
      globalThis.fetch = mockFetch;

      // Missing required name
      await expect(
        createTeamMember({
          name: '',
          roleTitle: 'Role',
          bio: 'Bio',
          credentials: [],
          order: 0,
          status: 'draft',
        }),
      ).rejects.toThrow();

      // Initials passed in body should be rejected by CreateTeamMemberSchema.strict()
      await expect(
        createTeamMember({
          name: 'Alice Smith',
          roleTitle: 'Role',
          bio: 'Bio',
          credentials: [],
          order: 0,
          status: 'draft',
          ...({ initials: 'AS' } as Record<string, unknown>),
        } as unknown as import('@site/shared').CreateTeamMember),
      ).rejects.toThrow();

      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('updateTeamMember', () => {
    it('sends PATCH /api/v1/admin/team/:id with quoted If-Match', async () => {
      setCachedCsrfToken('test-csrf-token');
      const updatedWire = { ...wireTeamMember, name: 'Alice Jones', initials: 'AJ', revision: 1 };
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ data: updatedWire }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ETag: '"1"',
            },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      const res = await updateTeamMember('64f1a2b3c4d5e6f7a8b9c0d3', 0, {
        name: 'Alice Jones',
      });
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/team/64f1a2b3c4d5e6f7a8b9c0d3');
      expect(call[1].method).toBe('PATCH');
      expect((call[1].headers as Record<string, string>)['If-Match']).toBe('"0"');
      expect(res.etag).toBe(1);
      expect(res.revision).toBe(1);
      expect(res.data.name).toBe('Alice Jones');
      expect(res.data.initials).toBe('AJ');
    });

    it('rejects extra keys in update body client-side', async () => {
      const mockFetch = vi.fn();
      globalThis.fetch = mockFetch;

      await expect(
        updateTeamMember('64f1a2b3c4d5e6f7a8b9c0d3', 0, {
          ...({ unknownProp: 'test' } as Record<string, unknown>),
        } as unknown as import('@site/shared').UpdateTeamMember),
      ).rejects.toThrow();

      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('deleteTeamMember', () => {
    it('sends DELETE /api/v1/admin/team/:id with quoted If-Match', async () => {
      setCachedCsrfToken('test-csrf-token');
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ success: true }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      const res = await deleteTeamMember('64f1a2b3c4d5e6f7a8b9c0d3', 1);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/team/64f1a2b3c4d5e6f7a8b9c0d3');
      expect(call[1].method).toBe('DELETE');
      expect((call[1].headers as Record<string, string>)['If-Match']).toBe('"1"');
      expect(res.success).toBe(true);
    });
  });
});
