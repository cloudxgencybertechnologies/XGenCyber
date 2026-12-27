/** @vitest-environment jsdom */
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import React from 'react';
import { AiServicesHero } from '../components/home/AiServicesHero';
import { categories } from '../lib/serviceCategories';
import type { PublicServiceCard } from '@site/shared';

afterEach(() => {
  cleanup();
});

const mockAiServices: PublicServiceCard[] = [
  {
    title: 'Custom AI Agents',
    slug: 'custom-ai-agents',
    category: 'ai',
    group: { slug: 'automation', name: 'Automation' },
    summary: 'Custom conversational agents and task automation.',
    iconKey: 'bot',
    order: 1,
  },
  {
    title: 'Enterprise RAG Systems',
    slug: 'enterprise-rag-systems',
    category: 'ai',
    group: { slug: 'retrieval', name: 'Retrieval' },
    summary: 'High-accuracy retrieval-augmented generation.',
    iconKey: 'sparkles',
    order: 2,
  },
  {
    title: 'Workflow Automation',
    slug: 'workflow-automation',
    category: 'ai',
    group: { slug: 'automation', name: 'Automation' },
    summary: 'Automating multi-step business processes.',
    iconKey: 'workflow',
    order: 3,
  },
  {
    title: 'Model Evaluation & Alignment',
    slug: 'model-evaluation',
    category: 'ai',
    group: { slug: 'governance', name: 'Governance' },
    summary: 'Benchmarking and evaluating LLM outputs.',
    iconKey: 'shield-check',
    order: 4,
  },
  {
    title: 'Fifth AI Service',
    slug: 'fifth-ai-service',
    category: 'ai',
    group: { slug: 'governance', name: 'Governance' },
    summary: 'Extra service that should be capped by max 4.',
    iconKey: 'code',
    order: 5,
  },
  {
    title: 'Security Penetration Testing',
    slug: 'penetration-testing',
    category: 'security',
    group: { slug: 'offensive', name: 'Offensive Security' },
    summary: 'Security assessment.',
    iconKey: 'network',
    order: 1,
  },
];

const mockSecurityService: PublicServiceCard = {
  title: 'Security Penetration Testing',
  slug: 'penetration-testing',
  category: 'security',
  group: { slug: 'offensive', name: 'Offensive Security' },
  summary: 'Security assessment.',
  iconKey: 'network',
  order: 1,
};

describe('ITEM C: AiServicesHero Component', () => {
  it('renders section with id="ai-solutions" and aria-labelledby matching heading', () => {
    const { container } = render(<AiServicesHero services={mockAiServices} />);
    const section = container.querySelector('section#ai-solutions');
    expect(section).not.toBeNull();
    const headingId = section?.getAttribute('aria-labelledby');
    expect(headingId).toBeTruthy();

    const heading = container.querySelector(`h2#${headingId}`);
    expect(heading).not.toBeNull();
    // Heading order: must be h2, not h1
    expect(container.querySelectorAll('h1').length).toBe(0);
    expect(heading?.textContent).toContain('AI');
    expect(heading?.textContent).toContain('Solutions');
  });

  it('renders paragraph matching the shared categories.ai.description constant verbatim', () => {
    render(<AiServicesHero services={mockAiServices} />);
    const paragraph = screen.getByText(categories.ai.description);
    expect(paragraph).toBeDefined();
    expect(paragraph.tagName.toLowerCase()).toBe('p');
  });

  it('renders checklist capped at 4 items containing only AI services sorted by order, each linking to /services/<slug>', () => {
    const { container } = render(<AiServicesHero services={mockAiServices} />);
    const list = container.querySelector('section#ai-solutions ul');
    expect(list).not.toBeNull();
    const items = list?.querySelectorAll('li');
    expect(items?.length).toBe(4);

    // Verify each item links to /services/<slug> and only includes AI services
    const links = list?.querySelectorAll('a');
    expect(links?.length).toBe(4);
    expect(links?.[0]?.getAttribute('href')).toBe('/services/custom-ai-agents');
    expect(links?.[0]?.textContent).toContain('Custom AI Agents');
    expect(links?.[1]?.getAttribute('href')).toBe('/services/enterprise-rag-systems');
    expect(links?.[1]?.textContent).toContain('Enterprise RAG Systems');
    expect(links?.[2]?.getAttribute('href')).toBe('/services/workflow-automation');
    expect(links?.[2]?.textContent).toContain('Workflow Automation');
    expect(links?.[3]?.getAttribute('href')).toBe('/services/model-evaluation');
    expect(links?.[3]?.textContent).toContain('Model Evaluation & Alignment');

    // Should NOT contain the fifth AI service or the security service
    expect(list?.textContent).not.toContain('Fifth AI Service');
    expect(list?.textContent).not.toContain('Security Penetration Testing');
  });

  it('omits the checklist when there are no AI services', () => {
    const securityOnlyServices: PublicServiceCard[] = [
      mockSecurityService,
    ];
    const { container } = render(<AiServicesHero services={securityOnlyServices} />);
    const list = container.querySelector('section#ai-solutions ul');
    expect(list).toBeNull();
    // But section, heading, paragraph, and CTA are still rendered
    expect(container.querySelector('section#ai-solutions')).not.toBeNull();
    expect(screen.getByText(categories.ai.description)).toBeDefined();
    expect(screen.getByRole('link', { name: /explore ai solutions/i })).toBeDefined();
  });

  it('renders CTA link with href="/services#category-ai" and correct label without nested buttons', () => {
    const { container } = render(<AiServicesHero services={mockAiServices} />);
    const cta = screen.getByRole('link', { name: /explore ai solutions/i });
    expect(cta).toBeDefined();
    expect(cta.getAttribute('href')).toBe('/services#category-ai');

    // Ensure no nested <button> inside <a> or <a> inside <button>
    expect(container.querySelectorAll('a button, button a').length).toBe(0);
  });

  it('contains no inline style attributes (CSP compliance)', () => {
    const { container } = render(<AiServicesHero services={mockAiServices} />);
    const elementsWithStyle = container.querySelectorAll('[style]');
    expect(elementsWithStyle.length).toBe(0);
  });
});
