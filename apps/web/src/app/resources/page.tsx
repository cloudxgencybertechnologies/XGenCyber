import React from 'react';
import type { Metadata } from 'next';
import { siteConfig } from '../../config/site';
import { Container } from '../../components/ui/Container';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';

export const metadata: Metadata = {
  title: 'Resources',
  description:
    'Technical publications, engineering guides, and security research advisories.',
  alternates: {
    canonical: `${siteConfig.siteUrl}/resources`,
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function ResourcesPage() {
  return (
    <div>
      <PageHeader
        title="Technical Resources & Publications"
        eyebrow="RESEARCH & GUIDES"
        description="Engineering whitepapers, assessment methodology overviews, and technical security benchmarks."
      />

      <Container className="py-20 sm:py-28">
        <div className="max-w-2xl mx-auto text-center p-10 rounded-card bg-white border border-border shadow-xs">
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-red mb-3 block">
            ANNOUNCEMENT
          </span>
          <h2 className="font-heading text-2xl font-bold text-ink mb-4">
            Publications Coming Soon
          </h2>
          <p className="text-slate text-base leading-relaxed mb-8">
            Technical whitepapers, research advisories, and security benchmarks will be published here. Check back soon for public releases.
          </p>

          <Button href="/contact" variant="primary">
            Request a Consultation
          </Button>
        </div>
      </Container>
    </div>
  );
}
