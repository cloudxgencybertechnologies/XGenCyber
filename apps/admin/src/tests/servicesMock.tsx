import React from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { ServicesPage } from '../pages/ServicesPage.js';
import type { AdminServiceDetail } from '../api/client.js';

export const mockGroups = [
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d2',
    name: 'Security Assessments',
    slug: 'security-assessments',
    category: 'security' as const,
    order: 1,
    revision: 1,
  },
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d5',
    name: 'AI Operations',
    slug: 'ai-operations',
    category: 'ai' as const,
    order: 2,
    revision: 1,
  },
];

export const mockServices = [
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    title: 'Penetration Testing',
    slug: 'penetration-testing',
    category: 'security' as const,
    group: '64f1a2b3c4d5e6f7a8b9c0d2',
    order: 1,
    status: 'published' as const,
    publishedAt: new Date('2026-01-01T00:00:00.000Z'),
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    revision: 3,
  },
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d3',
    title: 'Cloud Security Audit',
    slug: 'cloud-security-audit',
    category: 'security' as const,
    group: '64f1a2b3c4d5e6f7a8b9c0d2',
    order: 2,
    status: 'draft' as const,
    publishedAt: null,
    createdAt: new Date('2026-01-02T00:00:00.000Z'),
    updatedAt: new Date('2026-01-03T00:00:00.000Z'),
    revision: 1,
  },
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d4',
    title: 'AI Governance Framework',
    slug: 'ai-governance-framework',
    category: 'ai' as const,
    group: '64f1a2b3c4d5e6f7a8b9c0d5',
    order: 1,
    status: 'published' as const,
    publishedAt: new Date('2026-01-05T00:00:00.000Z'),
    createdAt: new Date('2026-01-04T00:00:00.000Z'),
    updatedAt: new Date('2026-01-05T00:00:00.000Z'),
    revision: 2,
  },
];

export function toMockDetail(
  item: (typeof mockServices)[0],
  overrides?: Partial<AdminServiceDetail>,
): AdminServiceDetail {
  return {
    id: item.id,
    title: item.title,
    slug: item.slug,
    category: item.category,
    group: item.group,
    summary: 'A full detailed evaluation of your security architecture and posture.',
    overview: ['Detailed overview paragraph.'],
    audience: [{ title: 'CTOs', text: 'Leaders needing assurance' }],
    deliverables: ['Executive report'],
    processSteps: [{ title: 'Discovery', text: 'Scoping targets' }],
    standards: ['ISO 27001'],
    faqs: [{ question: 'How long?', answer: 'One week.' }],
    iconKey: 'shield-check',
    relatedServices: [],
    order: item.order,
    status: item.status,
    revision: item.revision,
    publishedAt: item.publishedAt,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    ...overrides,
  };
}

export function LocationTracker(): React.JSX.Element {
  const location = useLocation();
  return <div data-testid="current-search">{location.search}</div>;
}

export function renderServicesPage(initialSearch = '') {
  return render(
    <MemoryRouter initialEntries={[`/services${initialSearch}`]}>
      <Routes>
        <Route
          path="/services"
          element={
            <>
              <LocationTracker />
              <ServicesPage />
            </>
          }
        />
        <Route path="/services/new" element={<div>New Service Page Target</div>} />
        <Route path="/services/:id" element={<div>Edit Service Page Target</div>} />
      </Routes>
    </MemoryRouter>,
  );
}
