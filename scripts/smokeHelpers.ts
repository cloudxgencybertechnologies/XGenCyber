import http from 'node:http';

export interface CountingServerHandle {
  server: http.Server;
  getCounts: () => Record<string, number>;
  getTotalRequests: () => number;
  close: () => Promise<void>;
}

export async function createCountingMockServer(port: number): Promise<CountingServerHandle> {
  const countingApiEndpointCounts: Record<string, number> = {};
  let totalCountingApiRequests = 0;

  const mockApiServer = http.createServer((req, res) => {
    const url = req.url || '';
    countingApiEndpointCounts[url] = (countingApiEndpointCounts[url] || 0) + 1;
    totalCountingApiRequests++;

    res.setHeader('Content-Type', 'application/json');

    if (url.startsWith('/api/v1/public/settings')) {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          data: {
            'site.contact': { email: 'contact@example.com' },
            'home.hero': {
              headline: 'Engineered for High-Consequence Environments',
              subheadline: 'Cybersecurity & AI services',
              ctaLabel: 'Request a Quote',
            },
            'home.trustItems': [{ title: 'Audited Defense', description: 'Zero compromise' }],
            'home.engagement': {
              heading: 'Structured Engagement',
              points: ['Assessment', 'Remediation'],
            },
          },
        }),
      );
    } else if (url.startsWith('/api/v1/public/services/cloud-penetration-testing')) {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          data: {
            title: 'Cloud Penetration Testing',
            slug: 'cloud-penetration-testing',
            category: 'security',
            group: { slug: 'offensive', name: 'Offensive Security' },
            summary: 'Simulate adversary tactics',
            overview: ['Deep technical security assessment.'],
            audience: [{ title: 'Security Teams', text: 'Validating controls.' }],
            deliverables: ['Detailed technical report'],
            processSteps: [{ title: 'Scoping', text: 'Define boundary.' }],
            standards: ['OWASP Top 10'],
            faqs: [{ question: 'How long does an assessment take?', answer: '1-2 weeks.' }],
            iconKey: 'scan-search',
            relatedServices: [],
            seo: {
              title: 'Cloud Penetration Testing Assessment',
              description: 'Simulate adversary tactics for cloud environments.',
            },
            publishedAt: new Date().toISOString(),
          },
        }),
      );
    } else if (url.startsWith('/api/v1/public/services/fake-404-service')) {
      res.writeHead(404);
      res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Service not found' } }));
    } else if (url.startsWith('/api/v1/public/services')) {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          data: [
            {
              title: 'Cloud Penetration Testing',
              slug: 'cloud-penetration-testing',
              category: 'security',
              group: { slug: 'offensive', name: 'Offensive Security' },
              summary: 'Simulate adversary tactics',
              iconKey: 'scan-search',
              order: 1,
            },
          ],
        }),
      );
    } else if (url.startsWith('/api/v1/public/team')) {
      res.writeHead(200);
      res.end(JSON.stringify({ data: [] }));
    } else if (url.startsWith('/api/v1/public/downloads')) {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          data: [
            {
              id: '507f1f77bcf86cd799439011',
              slug: 'owasp-top-10-cheat-sheet',
              title: 'OWASP Top 10 Cheat Sheet',
              description: 'Summary of critical web security risks.',
              category: 'cheat-sheet',
              fileType: 'PDF',
              sizeBytes: 1024,
              formattedSize: '1.0 KB',
              updatedAt: new Date().toISOString(),
            },
          ],
        }),
      );
    } else if (url.startsWith('/api/v1/public/groups')) {
      res.writeHead(200);
      res.end(JSON.stringify({ data: [{ slug: 'offensive', name: 'Offensive Security', category: 'security', order: 1 }] }));
    } else if (url.startsWith('/api/v1/public/faqs')) {
      res.writeHead(200);
      res.end(JSON.stringify({ data: [{ question: 'What is your methodology?', answer: 'Rigorous simulated adversarial testing.', category: 'security', scope: 'home', order: 1 }] }));
    } else if (url.startsWith('/api/v1/public/blog')) {
      res.writeHead(200);
      res.end(JSON.stringify({ data: [], total: 0, page: 1, totalPages: 1 }));
    } else if (url.startsWith('/api/v1/public/newsroom')) {
      res.writeHead(200);
      res.end(JSON.stringify({ data: [], total: 0, page: 1, totalPages: 1, availableCategories: [] }));
    } else if (url.startsWith('/api/v1/public/testimonials')) {
      res.writeHead(200);
      res.end(JSON.stringify({ data: [] }));
    } else if (url.startsWith('/api/v1/public/gallery')) {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          data: [],
          categories: [],
          pagination: { page: 1, limit: 12, total: 0, totalPages: 1 },
        }),
      );
    } else {
      res.writeHead(404);
      res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found' } }));
    }
  });

  await new Promise<void>((resolveServer) => {
    mockApiServer.listen(port, '127.0.0.1', () => {
      resolveServer();
    });
  });

  return {
    server: mockApiServer,
    getCounts: () => ({ ...countingApiEndpointCounts }),
    getTotalRequests: () => totalCountingApiRequests,
    close: () =>
      new Promise<void>((resolveClose) => {
        mockApiServer.close(() => resolveClose());
      }),
  };
}
