import React from 'react';
import type { Metadata } from 'next';
import { siteConfig } from '../../config/site';
import { Container } from '../../components/ui/Container';
import { PageHeader } from '../../components/ui/PageHeader';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'Terms and conditions governing website access and consultation inquiries.',
  alternates: {
    canonical: `${siteConfig.siteUrl}/terms`,
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function TermsPage() {
  return (
    <div>
      <PageHeader
        title="Terms of Service"
        eyebrow="LEGAL NOTICES"
        description="Conditions and engagement principles governing the use of this website and scoping inquiries."
      />

      <Container className="py-16 sm:py-20">
        <div className="max-w-3xl mx-auto">
          {/* Visible draft banner per D8 */}
          <div
            role="status"
            className="p-4 mb-8 bg-warn-bg text-warn-text border border-border rounded-btn text-center text-sm font-semibold"
          >
            DRAFT: pending legal review
          </div>

          <div className="space-y-10 text-slate text-sm sm:text-base leading-relaxed">
            <section aria-labelledby="acceptance-heading">
              <h2
                id="acceptance-heading"
                className="font-heading text-xl font-bold text-ink mb-3"
              >
                1. Website Access & Informational Scope
              </h2>
              <p>[TERMS_SECTION_TEXT]</p>
            </section>

            <section aria-labelledby="engagements-heading">
              <h2
                id="engagements-heading"
                className="font-heading text-xl font-bold text-ink mb-3"
              >
                2. Professional Engagements & Master Services Agreements
              </h2>
              <p>[TERMS_SECTION_TEXT]</p>
            </section>

            <section aria-labelledby="intellectual-property-heading">
              <h2
                id="intellectual-property-heading"
                className="font-heading text-xl font-bold text-ink mb-3"
              >
                3. Intellectual Property
              </h2>
              <p>[TERMS_SECTION_TEXT]</p>
            </section>

            <section aria-labelledby="liability-heading">
              <h2
                id="liability-heading"
                className="font-heading text-xl font-bold text-ink mb-3"
              >
                4. Limitations of Liability
              </h2>
              <p>[TERMS_SECTION_TEXT]</p>
            </section>
          </div>
        </div>
      </Container>
    </div>
  );
}
