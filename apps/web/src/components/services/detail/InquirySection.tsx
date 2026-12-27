import React from 'react';
import { LeadForm } from '../../form/LeadForm';
import { webEnv } from '../../../config/env';

export interface InquirySectionProps {
  serviceSlug: string;
  serviceTitle: string;
  serviceCategory: 'security' | 'ai';
  contactEmail?: string;
  siteKey?: string;
}

export function InquirySection({
  serviceSlug,
  serviceTitle,
  serviceCategory,
  contactEmail,
  siteKey,
}: InquirySectionProps) {
  return (
    <section
      id="inquire"
      aria-labelledby="inquire-heading"
      className="scroll-mt-24"
    >
      <div className="lg:grid lg:grid-cols-12 lg:gap-12 items-start">
        <div className="lg:col-span-5 mb-8 lg:mb-0">
          <span className="text-xs font-bold uppercase tracking-wider text-red mb-2 block">
            Get in Touch
          </span>
          <h2
            id="inquire-heading"
            className="font-heading text-2xl sm:text-3xl font-bold text-ink mb-3"
          >
            Request a Scoping Call
          </h2>
          <p className="text-slate text-sm sm:text-base leading-relaxed">
            Discuss timeline and engagement parameters for {serviceTitle}.
          </p>
        </div>

        <div className="lg:col-span-7">
          <div className="bg-white p-6 sm:p-8 rounded-xl border border-border shadow-sm">
            <LeadForm
              apiOrigin={webEnv.NEXT_PUBLIC_API_URL}
              siteKey={siteKey}
              contactEmail={contactEmail}
              lockedService={{ slug: serviceSlug, title: serviceTitle }}
              defaultInterestCategory={serviceCategory}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
