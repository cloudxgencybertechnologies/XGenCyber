import React from 'react';
import type { Metadata } from 'next';
import { siteConfig } from '../../config/site';
import { webEnv } from '../../config/env';
import { Container } from '../../components/ui/Container';
import { PageHeader } from '../../components/ui/PageHeader';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'Privacy policy and data collection disclosures.',
  alternates: {
    canonical: `${siteConfig.siteUrl}/privacy`,
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function PrivacyPage() {
  return (
    <div>
      <PageHeader
        title="Privacy Policy"
        eyebrow="LEGAL NOTICES"
        description="Information handling practices and data collection disclosures for website visitors and inquiry submissions."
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

          <div className="flex items-center justify-between pb-6 mb-8 border-b border-border">
            <span className="font-mono text-xs text-slate uppercase tracking-wider">
              Policy version: {webEnv.PRIVACY_POLICY_VERSION}
            </span>
            <span className="text-xs text-slate">
              Subject to change prior to formal publication
            </span>
          </div>

          <div className="space-y-10 text-slate text-sm sm:text-base leading-relaxed">
            <section aria-labelledby="scope-heading">
              <h2
                id="scope-heading"
                className="font-heading text-xl font-bold text-ink mb-3"
              >
                1. Scope and Application
              </h2>
              <p>[PRIVACY_SECTION_TEXT]</p>
            </section>

            <section aria-labelledby="collection-heading">
              <h2
                id="collection-heading"
                className="font-heading text-xl font-bold text-ink mb-3"
              >
                2. Information Collected Through Inquiries
              </h2>
              <p>[PRIVACY_SECTION_TEXT]</p>
            </section>

            <section aria-labelledby="turnstile-heading">
              <h2
                id="turnstile-heading"
                className="font-heading text-xl font-bold text-ink mb-3"
              >
                3. Security Verification & Bot Prevention
              </h2>
              <p>
                Our inquiry forms use Cloudflare Turnstile (a third-party service) to verify that submissions originate from human visitors rather than automated tools. Cloudflare Turnstile evaluates browser characteristics to validate requests without collecting visitor IP addresses for marketing profiles.
              </p>
            </section>

            <section aria-labelledby="retention-heading">
              <h2
                id="retention-heading"
                className="font-heading text-xl font-bold text-ink mb-3"
              >
                4. Data Retention & Inquiries
              </h2>
              <p>[PRIVACY_SECTION_TEXT]</p>
            </section>
          </div>
        </div>
      </Container>
    </div>
  );
}
