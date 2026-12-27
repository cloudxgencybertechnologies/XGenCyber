import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { siteConfig } from '../../../config/site';
import { webEnv } from '../../../config/env';
import { getPublicServiceDetail, getContactSettings, getPublicSettings } from '../../../lib/api';
import { safeJsonLd } from '../../../lib/safeJsonLd';
import {
  cleanText, cleanList, cleanAudience, cleanProcessSteps, cleanFaqs,
  cleanBenefits, cleanMethodology, cleanWhyPartner, cleanStructuredDeliverables, hasRealContent,
} from '../../../lib/contentGuards';
import { Container } from '../../../components/ui/Container';
import { ServiceHero } from '../../../components/services/detail/ServiceHero';
import { OverviewSection } from '../../../components/services/detail/OverviewSection';
import { BenefitsSection } from '../../../components/services/detail/BenefitsSection';
import { MethodologySection } from '../../../components/services/detail/MethodologySection';
import { AudienceSection } from '../../../components/services/detail/AudienceSection';
import { DeliverablesSection } from '../../../components/services/detail/DeliverablesSection';
import { ProcessSection } from '../../../components/services/detail/ProcessSection';
import { StandardsSection } from '../../../components/services/detail/StandardsSection';
import { WhyPartnerSection } from '../../../components/services/detail/WhyPartnerSection';
import { ServiceFaqSection } from '../../../components/services/detail/ServiceFaqSection';
import { RelatedServices } from '../../../components/services/detail/RelatedServices';
import { ServiceSidebarCard } from '../../../components/services/detail/ServiceSidebarCard';
import { InquirySection } from '../../../components/services/detail/InquirySection';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const res = await getPublicServiceDetail(slug);
  if (!res.ok) {
    return {};
  }
  const service = res.data;
  const rawTitle = service.seo?.title || service.title;
  const title = hasRealContent(rawTitle) ? rawTitle.trim() : service.title;
  const rawDesc = service.seo?.description || service.summary;
  const description = hasRealContent(rawDesc) ? rawDesc.trim() : siteConfig.description;
  const canonical = `${siteConfig.siteUrl}/services/${service.slug}`;
  const isOverviewPlaceholderOnly = cleanList(service.overview).length === 0;

  const metadata: Metadata = {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: 'website' },
  };

  if (isOverviewPlaceholderOnly) {
    metadata.robots = { index: false, follow: false };
  }

  return metadata;
}

export default async function ServiceDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const res = await getPublicServiceDetail(slug);

  if (!res.ok) {
    if (res.reason === 'not_found') {
      notFound();
    }
    throw new Error('Service temporarily unavailable');
  }

  const service = res.data;
  const [{ contact }, settingsRes] = await Promise.all([
    getContactSettings(),
    getPublicSettings(),
  ]);

  const contactEmail =
    contact?.email && !contact.email.includes('[') ? contact.email : undefined;

  let cleanedTrustItems: string[] = [];
  if (settingsRes.ok && settingsRes.data['home.trustItems']) {
    const raw = settingsRes.data['home.trustItems'];
    if (Array.isArray(raw)) {
      const strings = raw.filter((item): item is string => typeof item === 'string');
      cleanedTrustItems = cleanList(strings);
    }
  }

  const cleanedSummary = cleanText(service.summary);
  const cleanedOverview = cleanList(service.overview);
  const cleanedAudience = cleanAudience(service.audience);
  const cleanedDeliverables = cleanStructuredDeliverables(service.deliverables);
  const cleanedSteps = cleanProcessSteps(service.processSteps);
  const cleanedStandards = cleanList(service.standards);
  const cleanedFaqs = cleanFaqs(service.faqs);
  const cleanedBenefits = cleanBenefits(service.benefits);
  const cleanedMethodology = cleanMethodology(service.methodology);
  const cleanedWhyPartner = cleanWhyPartner(service.whyPartner);

  const headersList = await headers();
  const nonce = headersList.get('x-nonce') ?? undefined;
  const siteKey = webEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteConfig.siteUrl },
      { '@type': 'ListItem', position: 2, name: 'Services', item: `${siteConfig.siteUrl}/services` },
      { '@type': 'ListItem', position: 3, name: service.title, item: `${siteConfig.siteUrl}/services/${service.slug}` },
    ],
  };

  const serviceJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: service.title,
    url: `${siteConfig.siteUrl}/services/${service.slug}`,
    provider: { '@type': 'Organization', name: siteConfig.siteName, url: siteConfig.siteUrl },
    ...(cleanedSummary ? { description: cleanedSummary } : {}),
  };

  const faqJsonLd =
    cleanedFaqs.length > 0
      ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: cleanedFaqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: { '@type': 'Answer', text: faq.answer },
        })),
      }
      : null;

  const hasMethodologyOrProcess = cleanedMethodology.length > 0 || cleanedSteps.length > 0;
  const hasWhyPartner =
    (cleanedWhyPartner && cleanedWhyPartner.reasons && cleanedWhyPartner.reasons.length > 0) ||
    cleanedTrustItems.length >= 2;
  const hasRelatedServices =
    service.relatedServices &&
    service.relatedServices.some(
      (s) => s.slug !== service.slug && hasRealContent(s.title) && hasRealContent(s.summary),
    );

  return (
    <div className="bg-surface/10">
      {siteKey ? (
        <script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          async
          defer
          nonce={nonce}
        />
      ) : null}

      <script type="application/ld+json" nonce={nonce}>
        {safeJsonLd(breadcrumbJsonLd)}
      </script>
      <script type="application/ld+json" nonce={nonce}>
        {safeJsonLd(serviceJsonLd)}
      </script>
      {faqJsonLd ? (
        <script type="application/ld+json" nonce={nonce}>
          {safeJsonLd(faqJsonLd)}
        </script>
      ) : null}

      <ServiceHero
        title={service.title}
        category={service.category}
        groupName={service.group.name}
        summary={cleanedSummary}
        iconKey={service.iconKey}
      />

      <section
        className={`py-12 sm:py-16 border-b border-border/60 ${cleanedOverview.length === 0 ? 'hidden lg:block' : ''
          }`}
      >
        <Container>
          <div className="lg:grid lg:grid-cols-12 lg:gap-12 items-start">
            <div className="lg:col-span-8">
              <OverviewSection paragraphs={cleanedOverview} />
            </div>
            <aside className="hidden lg:block lg:col-span-4 sticky top-24">
              <ServiceSidebarCard title={service.title} summary={cleanedSummary} />
            </aside>
          </div>
        </Container>
      </section>

      {cleanedBenefits?.items?.length ? (
        <section className="py-12 sm:py-16 bg-surface/30 border-b border-border/60">
          <Container>
            <BenefitsSection
              serviceTitle={service.title}
              intro={cleanedBenefits.intro}
              items={cleanedBenefits.items}
              iconKey={service.iconKey}
            />
          </Container>
        </section>
      ) : null}

      {hasMethodologyOrProcess ? (
        <section className="py-12 sm:py-16 border-b border-border/60">
          <Container>
            {cleanedMethodology.length > 0 ? (
              <MethodologySection steps={cleanedMethodology} />
            ) : (
              <ProcessSection steps={cleanedSteps} />
            )}
          </Container>
        </section>
      ) : null}

      {hasWhyPartner ? (
        <section className="py-12 sm:py-16 bg-surface/30 border-b border-border/60">
          <Container>
            <WhyPartnerSection
              whyPartner={cleanedWhyPartner}
              trustItems={cleanedTrustItems}
            />
          </Container>
        </section>
      ) : null}

      {cleanedDeliverables.length > 0 ? (
        <section className="py-12 sm:py-16 border-b border-border/60">
          <Container>
            <DeliverablesSection items={cleanedDeliverables} />
          </Container>
        </section>
      ) : null}

      {cleanedAudience.length > 0 ? (
        <section className="py-12 sm:py-16 bg-surface/30 border-b border-border/60">
          <Container>
            <AudienceSection items={cleanedAudience} />
          </Container>
        </section>
      ) : null}

      {cleanedStandards.length > 0 ? (
        <section className="py-12 sm:py-16 border-b border-border/60">
          <Container>
            <StandardsSection standards={cleanedStandards} />
          </Container>
        </section>
      ) : null}

      {cleanedFaqs.length > 0 ? (
        <section className="py-12 sm:py-16 bg-surface/30 border-b border-border/60">
          <Container>
            <ServiceFaqSection faqs={cleanedFaqs} />
          </Container>
        </section>
      ) : null}

      {hasRelatedServices ? (
        <section className="py-12 sm:py-16 border-b border-border/60">
          <Container>
            <RelatedServices services={service.relatedServices} currentSlug={service.slug} />
          </Container>
        </section>
      ) : null}

      <div className="py-12 sm:py-20 bg-surface/40">
        <Container>
          <InquirySection
            serviceSlug={service.slug}
            serviceTitle={service.title}
            serviceCategory={service.category}
            contactEmail={contactEmail}
            siteKey={siteKey}
          />
        </Container>
      </div>
    </div>
  );
}
