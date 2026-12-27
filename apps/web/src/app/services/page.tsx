import React from 'react';
import type { Metadata } from 'next';
import { siteConfig } from '../../config/site';
import {
  getPublicGroupsWithFallback,
  getPublicServices,
  getPublicServicesWithFallback,
} from '../../lib/api';
import { Container } from '../../components/ui/Container';
import { PageHeader } from '../../components/ui/PageHeader';
import { ServiceCard } from '../../components/home/ServiceCard';
import { CtaPanel } from '../../components/home/CtaPanel';
import { serviceCategories } from '../../lib/serviceCategories';

export const metadata: Metadata = {
  title: 'Services',
  description:
    'Comprehensive cybersecurity assessments, penetration testing, and production-engineered AI solutions.',
  alternates: {
    canonical: `${siteConfig.siteUrl}/services`,
  },
  openGraph: {
    title: 'Services',
    description:
      'Comprehensive cybersecurity assessments, penetration testing, and production-engineered AI solutions.',
    url: `${siteConfig.siteUrl}/services`,
    type: 'website',
  },
};

export default async function ServicesPage() {
  const [groups, servicesRes] = await Promise.all([
    getPublicGroupsWithFallback(),
    getPublicServices(),
  ]);

  const services = servicesRes.ok
    ? servicesRes.data
    : await getPublicServicesWithFallback();


  return (
    <div>
      <PageHeader
        title="Specialized Services & Engineering"
        eyebrow="CAPABILITIES & PRACTICES"
        description="We deliver high-rigour security assessments and reliable AI integrations. Explore our practices below or request an engagement consultation."
      />

      <div className="py-16 sm:py-24 space-y-20">
        {serviceCategories.map((category) => {
          const categoryGroups = groups
            .filter((g) => g.category === category.key)
            .sort((a, b) => a.order - b.order);

          const groupsWithServices = categoryGroups
            .map((group) => {
              const groupServices = services
                .filter((s) => s.category === category.key && s.group.slug === group.slug)
                .sort((a, b) => a.order - b.order);
              return { group, services: groupServices };
            })
            .filter((item) => item.services.length > 0);

          if (groupsWithServices.length === 0) {
            return null;
          }

          return (
            <section
              key={category.key}
              aria-labelledby={`category-${category.key}`}
              className="scroll-mt-20"
            >
              <Container>
                <div className="mb-10 pb-6 border-b border-border">
                  <h2
                    id={`category-${category.key}`}
                    className="font-heading text-2xl sm:text-3xl font-bold text-ink mb-3"
                  >
                    {category.title}
                  </h2>
                  <p className="text-slate text-base max-w-2xl">
                    {category.description}
                  </p>
                </div>

                <div className="space-y-12">
                  {groupsWithServices.map(({ group, services: groupServices }) => (
                    <div key={group.slug}>
                      <h3 className="font-heading text-lg sm:text-xl font-bold text-ink mb-6 flex items-center gap-3">
                        <span>{group.name}</span>
                        <span className="text-xs font-mono font-normal text-slate bg-surface px-2 py-0.5 rounded border border-border">
                          {groupServices.length} {groupServices.length === 1 ? 'service' : 'services'}
                        </span>
                      </h3>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {groupServices.map((service) => (
                          <ServiceCard key={service.slug} service={service} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Container>
            </section>
          );
        })}
      </div>

      <CtaPanel />
    </div>
  );
}
