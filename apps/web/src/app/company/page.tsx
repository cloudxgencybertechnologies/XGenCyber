import React from 'react';
import type { Metadata } from 'next';
import { siteConfig } from '../../config/site';
import {
  getCompanySettings,
  getPublicTeamWithFallback,
  getContactSettings,
  getPublicFaqsWithFallback,
} from '../../lib/api';
import { Container } from '../../components/ui/Container';
import { PageHeader } from '../../components/ui/PageHeader';
import { ProcessSteps } from '../../components/home/ProcessSteps';
import { TeamCard } from '../../components/company/TeamCard';
import { FaqAccordion } from '../../components/home/FaqAccordion';
import { CtaPanel } from '../../components/home/CtaPanel';

export const metadata: Metadata = {
  title: 'About Us',
  description:
    'Our mission, engineering principles, and leadership in cybersecurity and AI systems.',
  alternates: {
    canonical: `${siteConfig.siteUrl}/company`,
  },
  openGraph: {
    title: 'About Us',
    description:
      'Our mission, engineering principles, and leadership in cybersecurity and AI systems.',
    url: `${siteConfig.siteUrl}/company`,
    type: 'website',
  },
};

export default async function CompanyPage() {
  const [companySettings, team, contactSettings, companyFaqs] = await Promise.all([
    getCompanySettings(),
    getPublicTeamWithFallback(),
    getContactSettings(),
    getPublicFaqsWithFallback('company'),
  ]);

  const { story } = companySettings;
  const { contact } = contactSettings;

  const isRealEmail =
    Boolean(contact?.email && !contact.email.includes('['));

  return (
    <div>
      <PageHeader
        title="Engineering Integrity & Precision"
        eyebrow="ABOUT US"
        description="We build AI, and we keep it secure. A consultancy dedicated to technical precision and transparent advisory."
      />

      <div className="py-16 sm:py-24 space-y-24">
        {/* Story Section */}
        <section aria-labelledby="story-heading">
          <Container>
            <div className="max-w-3xl">
              <h2
                id="story-heading"
                className="font-heading text-2xl sm:text-3xl font-bold text-ink mb-6"
              >
                Our Background & Focus
              </h2>
              <div className="space-y-4 text-slate text-base leading-relaxed mb-8">
                {story.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>

              {story.facts && story.facts.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 pt-6 border-t border-border">
                  {story.facts.map((fact, idx) => (
                    <div key={idx}>
                      <span className="block text-xs font-mono uppercase text-slate mb-1">
                        {fact.label}
                      </span>
                      <span className="font-heading text-xl font-bold text-ink">
                        {fact.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Container>
        </section>

        {/* Principles Section (D7 placeholders) */}
        <section aria-labelledby="principles-heading">
          <Container>
            <div className="mb-8">
              <h2
                id="principles-heading"
                className="font-heading text-2xl sm:text-3xl font-bold text-ink mb-3"
              >
                Guiding Principles
              </h2>
              <p className="text-slate text-base max-w-2xl">
                The technical standards and operating commitments underpinning our work.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 rounded-xl bg-white border border-border">
                <span className="font-mono text-xs font-semibold text-red mb-3 block">
                  01
                </span>
                <h3 className="font-heading text-lg font-bold text-ink mb-2">
                  [PRINCIPLE_1_TITLE]
                </h3>
                <p className="text-slate text-sm leading-relaxed">
                  [PRINCIPLE_1_DESCRIPTION]
                </p>
              </div>

              <div className="p-6 rounded-xl bg-white border border-border">
                <span className="font-mono text-xs font-semibold text-red mb-3 block">
                  02
                </span>
                <h3 className="font-heading text-lg font-bold text-ink mb-2">
                  [PRINCIPLE_2_TITLE]
                </h3>
                <p className="text-slate text-sm leading-relaxed">
                  [PRINCIPLE_2_DESCRIPTION]
                </p>
              </div>

              <div className="p-6 rounded-xl bg-white border border-border">
                <span className="font-mono text-xs font-semibold text-red mb-3 block">
                  03
                </span>
                <h3 className="font-heading text-lg font-bold text-ink mb-2">
                  [PRINCIPLE_3_TITLE]
                </h3>
                <p className="text-slate text-sm leading-relaxed">
                  [PRINCIPLE_3_DESCRIPTION]
                </p>
              </div>
            </div>
          </Container>
        </section>

        {/* Approach Section (reusing ProcessSteps) */}
        <ProcessSteps />

        {/* Team Section with id="team" */}
        <section
          id="team"
          className="scroll-mt-20"
          aria-labelledby="team-heading"
        >
          <Container>
            <div className="mb-10">
              <h2
                id="team-heading"
                className="font-heading text-2xl sm:text-3xl font-bold text-ink mb-3"
              >
                Leadership & Research Team
              </h2>
              <p className="text-slate text-base max-w-2xl">
                Specialists with technical backgrounds in offensive security and machine learning architectures.
              </p>
            </div>

            {team.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {team.map((member) => (
                  <TeamCard key={member.id} member={member} />
                ))}
              </div>
            ) : (
              <div className="p-8 rounded-xl bg-surface border border-border text-center max-w-2xl mx-auto">
                <p className="text-slate text-sm leading-relaxed">
                  Our engineering team profiles will be published here as our consultancy expands. In the meantime, please contact us for specific specialist bios and experience details.
                </p>
              </div>
            )}
          </Container>
        </section>

        {/* Careers Panel with id="careers" */}
        <section
          id="careers"
          className="scroll-mt-20 py-16 bg-surface border-y border-border"
          aria-labelledby="careers-heading"
        >
          <Container>
            <div className="max-w-2xl mx-auto text-center">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-red mb-3 block">
                OPPORTUNITIES
              </span>
              <h2
                id="careers-heading"
                className="font-heading text-2xl sm:text-3xl font-bold text-ink mb-4"
              >
                Careers & Research
              </h2>
              <p className="text-slate text-base leading-relaxed mb-6">
                We are always interested in speaking with talented offensive security researchers and machine learning engineers. We also welcome internship enquiries from students and early-career engineers.
              </p>

              {isRealEmail && contact?.email ? (
                <a
                  href={`mailto:${contact.email}`}
                  className="inline-flex items-center justify-center font-medium bg-red text-white hover:bg-red-hover px-6 py-3 rounded-btn text-sm focus:outline-none focus:ring-2 focus:ring-red transition-colors"
                >
                  Get in touch at {contact.email}
                </a>
              ) : (
                <p className="font-mono text-sm text-slate">
                  Reach out to [CAREERS_EMAIL] for inquiries.
                </p>
              )}
            </div>
          </Container>
        </section>

        {/* FAQs (scope 'company', only if non-empty) */}
        {companyFaqs.length > 0 && (
          <section aria-labelledby="company-faqs-heading">
            <Container>
              <div className="text-center mb-10">
                <h2
                  id="company-faqs-heading"
                  className="font-heading text-2xl sm:text-3xl font-bold text-ink mb-3"
                >
                  Company FAQs
                </h2>
              </div>
              <FaqAccordion faqs={companyFaqs} />
            </Container>
          </section>
        )}
      </div>

      <CtaPanel />
    </div>
  );
}
