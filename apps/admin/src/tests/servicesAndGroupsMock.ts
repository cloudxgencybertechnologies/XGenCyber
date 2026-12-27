import { ErrorCodes, type AdminServiceListItem } from '@site/shared';

export const mockSafeAdmin = {
  id: '64f1a2b3c4d5e6f7a8b9c0d1',
  email: 'admin@example.com',
  name: 'Admin Pair',
  role: 'admin',
  isActive: true,
  lastLoginAt: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

export interface WalkthroughCallFlags {
  publishCalled: boolean;
  reorderCalled: boolean;
  createGroupCalled: boolean;
  deleteGroupBlockedCalled: boolean;
  deleteGroupOkCalled: boolean;
}

export function createWalkthroughMockFetch(flags: WalkthroughCallFlags) {
  let servicesList: AdminServiceListItem[] = [
    {
      id: '64f1a2b3c4d5e6f7a8b9c001',
      title: 'Penetration Testing',
      slug: 'pen-testing',
      category: 'security' as const,
      group: '64f1a2b3c4d5e6f7a8b9c011',
      status: 'draft' as const,
      order: 1,
      revision: 0,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    },
    {
      id: '64f1a2b3c4d5e6f7a8b9c002',
      title: 'Vulnerability Management',
      slug: 'vuln-mgmt',
      category: 'security' as const,
      group: '64f1a2b3c4d5e6f7a8b9c011',
      status: 'draft' as const,
      order: 2,
      revision: 0,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    },
  ];

  let groupsList = [
    {
      id: '64f1a2b3c4d5e6f7a8b9c011',
      name: 'Threat Detection',
      slug: 'threat-detection',
      category: 'security' as const,
      order: 1,
      revision: 0,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    },
  ];

  return async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const urlStr = String(url);
    const method = init?.method || 'GET';

    // 1. Auth check
    if (urlStr.includes('/api/v1/admin/auth/me')) {
      return new Response(JSON.stringify(mockSafeAdmin), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 2. CSRF Token
    if (urlStr.includes('/api/v1/admin/auth/csrf')) {
      return new Response(JSON.stringify({ csrfToken: 'fake-csrf-token' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 3. Dashboard metrics (rendered on initial landing)
    if (urlStr.includes('/api/v1/admin/dashboard')) {
      return new Response(
        JSON.stringify({
          data: {
            newLeads: 0,
            leadsLast30Days: 0,
            servicesByStatus: { published: 0, draft: 2 },
            recentAudit: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    // 4. Groups API
    if (urlStr.includes('/api/v1/admin/groups')) {
      if (method === 'GET') {
        return new Response(
          JSON.stringify({
            data: groupsList,
            meta: { total: groupsList.length },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (method === 'POST') {
        flags.createGroupCalled = true;
        const body = JSON.parse(String(init?.body || '{}'));
        const newGrp = {
          id: '64f1a2b3c4d5e6f7a8b9c099',
          name: body.name,
          slug: body.slug,
          category: body.category,
          order: body.order,
          revision: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        groupsList.push(newGrp);
        return new Response(
          JSON.stringify({
            data: newGrp,
          }),
          {
            status: 201,
            headers: { 'Content-Type': 'application/json', ETag: '"0"' },
          },
        );
      }

      if (method === 'DELETE') {
        if (urlStr.includes('64f1a2b3c4d5e6f7a8b9c011')) {
          flags.deleteGroupBlockedCalled = true;
          return new Response(
            JSON.stringify({
              error: {
                code: ErrorCodes.CONFLICT,
                message: 'Group is assigned to existing services',
              },
            }),
            {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            },
          );
        }

        if (urlStr.includes('64f1a2b3c4d5e6f7a8b9c099')) {
          flags.deleteGroupOkCalled = true;
          groupsList = groupsList.filter((g) => g.id !== '64f1a2b3c4d5e6f7a8b9c099');
          return new Response(
            JSON.stringify({ success: true }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
      }
    }

    // 5. Services API
    if (urlStr.includes('/api/v1/admin/services')) {
      if (urlStr.includes('/publish') && method === 'POST') {
        flags.publishCalled = true;
        servicesList = servicesList.map((s) =>
          s.id === '64f1a2b3c4d5e6f7a8b9c001' ? { ...s, status: 'published', revision: 1 } : s,
        );
        return new Response(
          JSON.stringify({
            data: {
              id: '64f1a2b3c4d5e6f7a8b9c001',
              category: 'security',
              title: 'Penetration Testing',
              slug: 'pen-testing',
              group: '64f1a2b3c4d5e6f7a8b9c011',
              summary: 'Comprehensive penetration testing services.',
              overview: ['In-depth vulnerability assessments.'],
              audience: [{ title: 'CTOs', text: 'Leaders needing assurance' }],
              deliverables: ['Executive report'],
              processSteps: [{ title: 'Scoping', text: 'Define boundaries' }],
              standards: ['NIST SP 800-115'],
              faqs: [{ question: 'How long?', answer: '1-2 weeks.' }],
              iconKey: 'shield-check',
              relatedServices: [],
              order: 1,
              seo: { title: 'Pen Testing', description: 'Pen testing evaluation.' },
              status: 'published',
              revision: 1,
              publishedAt: '2026-01-02T00:00:00.000Z',
              createdBy: '64f1a2b3c4d5e6f7a8b9c0d1',
              updatedBy: '64f1a2b3c4d5e6f7a8b9c0d1',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-02T00:00:00.000Z',
            },
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json', ETag: '"1"' },
          },
        );
      }

      if (urlStr.includes('/reorder') && method === 'PATCH') {
        flags.reorderCalled = true;
        const body = JSON.parse(String(init?.body || '[]'));
        const s1 = servicesList.find((s) => s.id === body[0].id)!;
        const s2 = servicesList.find((s) => s.id === body[1].id)!;
        s1.order = body[0].order;
        s2.order = body[1].order;
        servicesList = [s2, s1];
        return new Response(
          JSON.stringify({ success: true }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (method === 'GET') {
        return new Response(
          JSON.stringify({
            data: servicesList,
            meta: { total: servicesList.length, page: 1, limit: 20 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
    }

    return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found' } }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  };
}
