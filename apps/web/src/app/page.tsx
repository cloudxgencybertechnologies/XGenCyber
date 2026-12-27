import React from 'react';
import type { Metadata } from 'next';
import { siteConfig } from '../config/site';
import {
  getHomeSettings,
  getPublicServicesWithFallback,
  getPublicFaqsWithFallback,
} from '../lib/api';
import { getPublicTestimonials } from '../lib/testimonialsApi';
import { HeroSection } from '../components/home/HeroSection';
import { ValuesSection } from '../components/home/ValuesSection';
import { AiServicesHero } from '../components/home/AiServicesHero';
import { ServicesShowcase } from '../components/home/ServicesShowcase';
import { TrustStrip } from '../components/home/TrustStrip';
import { SpotlightCards } from '../components/home/SpotlightCards';
import { FeaturedTestimonialsSection } from '../components/home/FeaturedTestimonialsSection';
import { FaqSection } from '../components/home/FaqSection';
import { CtaPanel } from '../components/home/CtaPanel';

export const metadata: Metadata = {
  alternates: {
    canonical: siteConfig.siteUrl,
  },
};

export default async function HomePage() {
  const [homeSettings, services, faqs, testimonialsRes] = await Promise.all([
    getHomeSettings(),
    getPublicServicesWithFallback(),
    getPublicFaqsWithFallback('home'),
    getPublicTestimonials(),
  ]);

  const featuredTestimonials = testimonialsRes.ok
    ? testimonialsRes.data.data.filter((t) => t.featured).slice(0, 3)
    : [];

  const servicesMap: Record<string, string> = {};
  for (const s of services) {
    servicesMap[s.slug] = s.title;
  }

  return (
    <div>
      <HeroSection hero={homeSettings.hero} />
      <ValuesSection />
      <AiServicesHero services={services} />
      <ServicesShowcase services={services} />
      <TrustStrip trustItems={homeSettings.trustItems} />
      <SpotlightCards />
      {featuredTestimonials.length > 0 && (
        <FeaturedTestimonialsSection
          testimonials={featuredTestimonials}
          servicesMap={servicesMap}
        />
      )}
      <FaqSection faqs={faqs} />
      <CtaPanel />
    </div>
  );
}
