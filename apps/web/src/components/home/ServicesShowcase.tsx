'use client';

import React, { useState } from 'react';
import { Container } from '../ui/Container';
import { SectionHeader } from '../ui/SectionHeader';
import { TabSwitcher } from './TabSwitcher';
import { ServiceCard } from './ServiceCard';
import type { PublicServiceCard } from '@site/shared';

export interface ServicesShowcaseProps {
  services: PublicServiceCard[];
}

export function ServicesShowcase({ services }: ServicesShowcaseProps) {
  const [activeTab, setActiveTab] = useState<'security' | 'ai'>('security');

  const securityServices = services.filter((s) => s.category === 'security');
  const aiServices = services.filter((s) => s.category === 'ai');

  return (
    <section id="services" className="py-20 sm:py-28 bg-surface" aria-labelledby="services-showcase-heading">
      <Container>
        <SectionHeader
          monoLabel="SERVICES"
          headingRegular="Security and AI, under"
          headingItalic="one roof."
          description="Technical practices across cybersecurity assessments and artificial intelligence evaluations."
          className="mb-8"
        />

        <TabSwitcher activeTab={activeTab} onTabChange={setActiveTab} />

        {/* Both tab panels exist in the server-rendered HTML for no-JS access and SEO */}
        <div
          role="tabpanel"
          id="tabpanel-security"
          aria-labelledby="tab-security"
          hidden={activeTab !== 'security'}
          className={activeTab === 'security' ? 'block' : 'hidden'}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {securityServices.map((service) => (
              <ServiceCard key={service.slug} service={service} />
            ))}
          </div>
        </div>

        <div
          role="tabpanel"
          id="tabpanel-ai"
          aria-labelledby="tab-ai"
          hidden={activeTab !== 'ai'}
          className={activeTab === 'ai' ? 'block' : 'hidden'}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {aiServices.map((service) => (
              <ServiceCard key={service.slug} service={service} />
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}
