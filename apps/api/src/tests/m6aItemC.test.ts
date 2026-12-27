import crypto from 'node:crypto';
import { describe, it, expect, vi } from 'vitest';
import { Service } from '../models/Service.js';
import { ServiceGroup } from '../models/ServiceGroup.js';
import {
  buildServiceRevalidationPaths,
  buildGroupRevalidationPaths,
  createRevalidationClient,
} from '../services/revalidate.js';
import { buildServiceAuditChanges, buildGroupAuditChanges } from '../services/audit.js';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';

describe('ITEM C: Models, Revalidation, and Audit Diff Helper', () => {
  it('Service and ServiceGroup schemas include revision with default 0', () => {
    const service = new Service({
      title: 'Cloud Penetration Testing',
      slug: 'cloud-penetration-testing',
      category: 'security',
      group: '507f1f77bcf86cd799439011',
      summary: 'Thorough penetration testing for cloud infrastructure.',
      overview: ['First paragraph of cloud pentest overview.'],
      iconKey: 'cloud',
    });
    expect(service.revision).toBe(0);

    const group = new ServiceGroup({
      name: 'Assessment',
      slug: 'assessment',
      category: 'security',
      order: 1,
    });
    expect(group.revision).toBe(0);
  });

  it('buildServiceRevalidationPaths builds exact allowlisted paths or throws on invalid slug', () => {
    expect(buildServiceRevalidationPaths('cloud-audit')).toEqual([
      '/',
      '/services',
      '/services/cloud-audit',
    ]);
    expect(() => buildServiceRevalidationPaths('INVALID SLUG!')).toThrow();
    expect(() => buildServiceRevalidationPaths('')).toThrow();
  });

  it('buildGroupRevalidationPaths returns / and /services', () => {
    expect(buildGroupRevalidationPaths()).toEqual(['/', '/services']);
  });

  it('createRevalidationClient sends correct HMAC signature and headers, and never throws on network failure', async () => {
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};
    let capturedBody = '';

    const mockFetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url);
      capturedHeaders = init?.headers as Record<string, string>;
      capturedBody = String(init?.body);
      return { ok: true, status: 200 };
    });

    const client = createRevalidationClient(mockTestEnv, mockFetch as unknown as typeof fetch);
    await client.revalidate(['/', '/services']);

    expect(capturedUrl).toBe(mockTestEnv.REVALIDATE_URL);
    expect(capturedHeaders['Content-Type']).toBe('application/json');
    expect(capturedHeaders['X-Timestamp']).toBeDefined();
    expect(capturedHeaders['X-Signature']).toBeDefined();

    const timestamp = capturedHeaders['X-Timestamp'];
    const expectedSig = crypto
      .createHmac('sha256', mockTestEnv.REVALIDATE_SECRET)
      .update(`${timestamp}.${capturedBody}`)
      .digest('hex');
    expect(capturedHeaders['X-Signature']).toBe(expectedSig);

    // Verify it never throws on fetch rejection
    const failingFetch = vi.fn().mockRejectedValue(new Error('Network offline'));
    const resilientClient = createRevalidationClient(mockTestEnv, failingFetch as unknown as typeof fetch);
    await expect(resilientClient.revalidate(['/'])).resolves.toBeUndefined();
  });

  it('buildServiceAuditChanges reports field name only for long text and from/to for scalars (D5)', () => {
    const before = {
      title: 'Old Title',
      slug: 'old-slug',
      category: 'security' as const,
      group: '507f1f77bcf86cd799439011',
      iconKey: 'cloud',
      order: 1,
      status: 'draft',
      summary: 'Old summary text exceeding twenty characters.',
      overview: ['Old overview paragraph.'],
      audience: [{ title: 'CTOs', text: 'Old text' }],
      deliverables: ['Old item'],
      processSteps: [{ title: 'Step 1', text: 'Old step' }],
      standards: ['OWASP Top 10'],
      faqs: [{ question: 'Old Q?', answer: 'Old A' }],
      seo: { title: 'Old SEO' },
    };

    const after = {
      title: 'New Title',
      slug: 'old-slug', // unchanged
      category: 'security' as const,
      group: '507f1f77bcf86cd799439011',
      iconKey: 'shield-check',
      order: 2,
      status: 'published',
      summary: 'New summary text exceeding twenty characters.',
      overview: ['New overview paragraph.'],
      audience: [{ title: 'CISOs', text: 'New text' }],
      deliverables: ['New item'],
      processSteps: [{ title: 'Step 1', text: 'New step' }],
      standards: ['NIST CSF'],
      faqs: [{ question: 'New Q?', answer: 'New A' }],
      seo: { title: 'New SEO' },
    };

    const changes = buildServiceAuditChanges(before, after);

    // Scalar fields have from/to
    expect(changes).toContainEqual({ field: 'title', from: 'Old Title', to: 'New Title' });
    expect(changes).toContainEqual({ field: 'iconKey', from: 'cloud', to: 'shield-check' });
    expect(changes).toContainEqual({ field: 'order', from: 1, to: 2 });
    expect(changes).toContainEqual({ field: 'status', from: 'draft', to: 'published' });

    // Long text fields have NO from/to (field name only)
    expect(changes).toContainEqual({ field: 'summary' });
    expect(changes).toContainEqual({ field: 'overview' });
    expect(changes).toContainEqual({ field: 'audience' });
    expect(changes).toContainEqual({ field: 'deliverables' });
    expect(changes).toContainEqual({ field: 'processSteps' });
    expect(changes).toContainEqual({ field: 'standards' });
    expect(changes).toContainEqual({ field: 'faqs' });
    expect(changes).toContainEqual({ field: 'seo' });

    // Unchanged fields are not included
    expect(changes.find((c) => c.field === 'slug')).toBeUndefined();
  });

  it('buildGroupAuditChanges computes scalar diffs for groups', () => {
    const changes = buildGroupAuditChanges(
      { name: 'Old Group', order: 1 },
      { name: 'New Group', order: 2 },
    );
    expect(changes).toEqual([
      { field: 'name', from: 'Old Group', to: 'New Group' },
      { field: 'order', from: 1, to: 2 },
    ]);
  });

  it('createApp accepts revalidationClient option in AppOptions', () => {
    const mockClient = { revalidate: vi.fn() };
    const app = createApp({ env: mockTestEnv, revalidationClient: mockClient });
    expect(app).toBeDefined();
  });
});
