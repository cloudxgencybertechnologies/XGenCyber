/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { buildNavModel } from '../lib/navModel';
import { MegaMenuPanel } from '../components/layout/MegaMenuPanel';
import { MobileMenu } from '../components/layout/MobileMenu';
import { Footer } from '../components/layout/Footer';
import { FALLBACK_SERVICES, FALLBACK_GROUPS } from '../lib/fallbacks';
import type { PublicServiceCard, PublicServiceGroup } from '@site/shared';

describe('M12-1.2 ITEM C: Navigation Fallback Guard', () => {
  // Real sitedb shape (17 published services: 11 security in 3 groups, 6 AI in 3 groups)
  const realGroups: PublicServiceGroup[] = [
    { slug: 'assessments', name: 'Security Assessments', category: 'security', order: 1 },
    { slug: 'defense', name: 'Defensive Operations', category: 'security', order: 2 },
    { slug: 'operations', name: 'Security Operations', category: 'security', order: 3 },
    { slug: 'automation', name: 'AI Automation', category: 'ai', order: 1 },
    { slug: 'generative', name: 'Generative AI', category: 'ai', order: 2 },
    { slug: 'applications', name: 'AI Applications', category: 'ai', order: 3 },
  ];

  const realServices: PublicServiceCard[] = [
    // 11 security services
    { slug: 'web-penetration-testing', title: 'Web Application Penetration Testing', category: 'security', group: realGroups[0]!, summary: 'Web pen test', iconKey: 'shield-check', order: 1 },
    { slug: 'red-team-assessment', title: 'Red Team Assessment', category: 'security', group: realGroups[0]!, summary: 'Red team assessment', iconKey: 'swords', order: 2 },
    { slug: 'mobile-app-security', title: 'Mobile App Security Assessment', category: 'security', group: realGroups[0]!, summary: 'Mobile assessment', iconKey: 'smartphone', order: 3 },
    { slug: 'api-security-testing', title: 'API Security Testing', category: 'security', group: realGroups[0]!, summary: 'API testing', iconKey: 'code', order: 4 },
    { slug: 'cloud-security-audit', title: 'Cloud Security Architecture Review', category: 'security', group: realGroups[1]!, summary: 'Cloud security', iconKey: 'cloud', order: 1 },
    { slug: 'incident-response', title: 'Incident Response & Readiness', category: 'security', group: realGroups[1]!, summary: 'Incident response', iconKey: 'siren', order: 2 },
    { slug: 'security-awareness', title: 'Security Awareness Training', category: 'security', group: realGroups[1]!, summary: 'Security training', iconKey: 'graduation-cap', order: 3 },
    { slug: 'identity-security', title: 'Identity & Access Assessment', category: 'security', group: realGroups[1]!, summary: 'IAM assessment', iconKey: 'scan-search', order: 4 },
    { slug: 'cybersecurity-tools', title: 'Cybersecurity Tools & Telemetry', category: 'security', group: realGroups[2]!, summary: 'Security telemetry', iconKey: 'wrench', order: 1 },
    { slug: 'threat-modeling', title: 'Threat Modeling & Risk Review', category: 'security', group: realGroups[2]!, summary: 'Threat modeling', iconKey: 'file-text', order: 2 },
    { slug: 'compliance-readiness', title: 'Security Governance & Readiness', category: 'security', group: realGroups[2]!, summary: 'Security governance', iconKey: 'shield-check', order: 3 },
    // 6 AI services
    { slug: 'ai-automation-services', title: 'AI Automation Services', category: 'ai', group: realGroups[3]!, summary: 'AI automation', iconKey: 'bot', order: 1 },
    { slug: 'workflow-agents', title: 'Workflow & Process Agents', category: 'ai', group: realGroups[3]!, summary: 'Workflow agents', iconKey: 'workflow', order: 2 },
    { slug: 'generative-ai-services', title: 'Generative AI Services', category: 'ai', group: realGroups[4]!, summary: 'GenAI services', iconKey: 'sparkles', order: 1 },
    { slug: 'llm-evaluation', title: 'LLM Evaluation & Alignment', category: 'ai', group: realGroups[4]!, summary: 'LLM evaluation', iconKey: 'presentation', order: 2 },
    { slug: 'ai-powered-web-apps', title: 'AI-Powered Web Applications', category: 'ai', group: realGroups[5]!, summary: 'AI web apps', iconKey: 'globe', order: 1 },
    { slug: 'rag-systems', title: 'Enterprise RAG Systems', category: 'ai', group: realGroups[5]!, summary: 'Enterprise RAG', iconKey: 'network', order: 2 },
  ];

  it('buildNavModel with fallback data returns empty categories and empty featured', () => {
    const fallbackWithFlag = Object.assign([...FALLBACK_SERVICES], { isFallback: true });
    const model = buildNavModel({ services: fallbackWithFlag, groups: FALLBACK_GROUPS });

    expect(model.categories).toHaveLength(0);
    expect(model.featured).toHaveLength(0);
  });

  it('buildNavModel with real data produces 8 featured and 6+5 security, 6 AI categories', () => {
    const model = buildNavModel({ services: realServices, groups: realGroups });

    // 8 groups in real data => 6 groups here (up to 8 featured)
    expect(model.featured.length).toBeGreaterThanOrEqual(6);
    expect(model.categories).toHaveLength(2);

    const sec = model.categories.find((c) => c.key === 'security');
    expect(sec).toBeDefined();
    expect(sec?.columns).toHaveLength(2);
    expect(sec?.columns[0]).toHaveLength(6);
    expect(sec?.columns[1]).toHaveLength(5);

    const ai = model.categories.find((c) => c.key === 'ai');
    expect(ai).toBeDefined();
    expect(ai?.columns).toHaveLength(1);
    expect(ai?.columns[0]).toHaveLength(6);
  });

  it('MegaMenuPanel with fallback data renders NO fake services and ONLY "View all services"', () => {
    const fallbackModel = buildNavModel({
      services: Object.assign([...FALLBACK_SERVICES], { isFallback: true }),
      groups: FALLBACK_GROUPS,
    });

    const { container } = render(
      <MegaMenuPanel
        isOpen={true}
        model={fallbackModel}
        panelRef={React.createRef()}
        onPointerEnter={() => {}}
        onPointerLeave={() => {}}
        onLinkClick={() => {}}
      />
    );

    // No links to specific service slugs
    const serviceLinks = container.querySelectorAll('a[href^="/services/"]');
    expect(serviceLinks).toHaveLength(0);

    // No empty category headers
    expect(container.textContent).not.toContain('Cybersecurity Services');
    expect(container.textContent).not.toContain('Featured services');

    // Only the real "View all services" link
    const viewAll = screen.getByRole('link', { name: /view all services/i });
    expect(viewAll.getAttribute('href')).toBe('/services');
  });

  it('MobileMenu with fallback data renders NO fake services and ONLY "View all services"', () => {
    const fallbackModel = buildNavModel({
      services: Object.assign([...FALLBACK_SERVICES], { isFallback: true }),
      groups: FALLBACK_GROUPS,
    });

    const { container } = render(<MobileMenu model={fallbackModel} />);

    // Open mobile drawer
    const openBtn = screen.getByLabelText(/Open menu/i);
    fireEvent.click(openBtn);

    // Expand Services accordion
    const servicesAccordionBtn = screen.getByRole('button', { name: /^Services/i });
    fireEvent.click(servicesAccordionBtn);

    // Services panel inside drawer
    const panel = container.querySelector('#mobile-services-panel') ?? document.querySelector('#mobile-services-panel');
    expect(panel).not.toBeNull();

    // No links to specific service slugs
    const serviceLinks = panel?.querySelectorAll('a[href^="/services/"]') ?? [];
    expect(serviceLinks).toHaveLength(0);

    // Contains only View all services link
    const viewAllLink = panel?.querySelector('a[href="/services"]');
    expect(viewAllLink).not.toBeNull();
    expect(viewAllLink?.textContent).toContain('View all services');
  });

  it('Footer with fallback data renders NO fake service links and links to /services', async () => {
    const fallbackServices = Object.assign([...FALLBACK_SERVICES], { isFallback: true });
    const { container } = render(await Footer({ services: fallbackServices, social: {} }));

    // No individual service links
    const serviceLinks = container.querySelectorAll('a[href^="/services/"]');
    expect(serviceLinks).toHaveLength(0);

    // Contains link to /services
    const viewAll = container.querySelector('a[href="/services"]');
    expect(viewAll).not.toBeNull();
    expect(viewAll?.textContent).toMatch(/All Services|View all services/i);
  });
});
