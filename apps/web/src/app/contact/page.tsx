import React from 'react';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Mail, Phone, MapPin, Clock } from 'lucide-react';
import { SlugSchema } from '@site/shared';
import { siteConfig } from '../../config/site';
import { webEnv } from '../../config/env';
import {
  getPublicServices,
  getContactSettings,
  getPublicFaqsWithFallback,
} from '../../lib/api';
import { Container } from '../../components/ui/Container';
import { PageHeader } from '../../components/ui/PageHeader';
import { LeadForm } from '../../components/form/LeadForm';
import { FaqAccordion } from '../../components/home/FaqAccordion';
import { getProductBySlug } from '../../lib/products';

export function resolveProductPrefill(productQuery?: string): string {
  if (!productQuery || typeof productQuery !== 'string') return '';
  const product = getProductBySlug(productQuery);
  if (!product) return '';
  return `I'm interested in ${product.name}.`;
}

interface PageProps {
  searchParams: Promise<{ service?: string; product?: string }>;
}

export const metadata: Metadata = {
  title: 'Contact',
  description:
    'Request a confidential scoping consultation with our cybersecurity and AI engineering teams.',
  alternates: {
    canonical: `${siteConfig.siteUrl}/contact`,
  },
  openGraph: {
    title: 'Contact',
    description:
      'Request a confidential scoping consultation with our cybersecurity and AI engineering teams.',
    url: `${siteConfig.siteUrl}/contact`,
    type: 'website',
  },
};

export default async function ContactPage({ searchParams }: PageProps) {
  const [servicesRes, contactSettings, contactFaqs] = await Promise.all([
    getPublicServices(),
    getContactSettings(),
    getPublicFaqsWithFallback('contact'),
  ]);

  // API only, no fallback: if unavailable pass an empty array
  const services = servicesRes.ok ? servicesRes.data : [];

  const search = await searchParams;
  let preselectedServiceSlug = '';
  if (typeof search.service === 'string') {
    const parsed = SlugSchema.safeParse(search.service);
    if (parsed.success && services.some((s) => s.slug === parsed.data)) {
      preselectedServiceSlug = parsed.data;
    }
  }

  const prefilledMessage = resolveProductPrefill(search.product);

  const { contact } = contactSettings;
  const isRealEmail = Boolean(contact?.email && !contact.email.includes('['));
  const isRealPhone = Boolean(contact?.phone && !contact.phone.includes('['));
  const isRealAddress = Boolean(contact?.address && !contact.address.includes('['));
  const isRealHours = Boolean(contact?.hours && !contact.hours.includes('['));
  const isRealResponse = Boolean(
    contact?.responseTime && !contact.responseTime.includes('[')
  );

  // Turnstile script tag (D1)
  const headersList = await headers();
  const nonce = headersList.get('x-nonce') ?? undefined;
  const siteKey = webEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  return (
    <div>
      {/* D1: Turnstile script tag on server component only */}
      {siteKey ? (
        <script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          async
          defer
          nonce={nonce}
        />
      ) : null}

      <PageHeader
        title="Contact & Scoping Inquiries"
        eyebrow="GET IN TOUCH"
        description="Discuss your security assessment boundaries or artificial intelligence engineering needs. All inquiries are held in strict confidence."
      />

      <Container className="py-16 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Left Column: Consultation Lead Form */}
          <div className="lg:col-span-7">
            <h2 className="font-heading text-2xl font-bold text-ink mb-6">
              Request a Consultation
            </h2>
            <LeadForm
              apiOrigin={webEnv.NEXT_PUBLIC_API_URL}
              siteKey={siteKey}
              contactEmail={isRealEmail && contact ? contact.email : undefined}
              preselectedServiceSlug={preselectedServiceSlug}
              prefilledMessage={prefilledMessage}
              services={services.map((s) => ({ slug: s.slug, title: s.title }))}
            />
          </div>

          {/* Right Column: Direct Contact & What Happens Next */}
          <div className="lg:col-span-5 space-y-12">
            {/* Direct Contact Details */}
            <div className="p-8 rounded-xl bg-white border border-border shadow-xs">
              <h2 className="font-heading text-xl font-bold text-ink mb-6">
                Direct Contact
              </h2>

              <ul className="space-y-4 text-sm">
                {contact?.email && (
                  <li className="flex items-start gap-3">
                    <Mail className="w-5 h-5 text-red flex-shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <span className="block text-xs font-mono uppercase text-slate mb-0.5">
                        Email
                      </span>
                      {isRealEmail ? (
                        <a
                          href={`mailto:${contact.email}`}
                          className="text-ink font-medium hover:text-red transition-colors focus:outline-none focus:ring-1 focus:ring-red rounded"
                        >
                          {contact.email}
                        </a>
                      ) : (
                        <span className="font-mono text-slate">{contact.email}</span>
                      )}
                    </div>
                  </li>
                )}

                {contact?.phone && (
                  <li className="flex items-start gap-3">
                    <Phone className="w-5 h-5 text-red flex-shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <span className="block text-xs font-mono uppercase text-slate mb-0.5">
                        Phone
                      </span>
                      {isRealPhone ? (
                        <a
                          href={`tel:${contact.phone}`}
                          className="text-ink font-medium hover:text-red transition-colors focus:outline-none focus:ring-1 focus:ring-red rounded"
                        >
                          {contact.phone}
                        </a>
                      ) : (
                        <span className="font-mono text-slate">{contact.phone}</span>
                      )}
                    </div>
                  </li>
                )}

                {contact?.address && (
                  <li className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-red flex-shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <span className="block text-xs font-mono uppercase text-slate mb-0.5">
                        Office Location
                      </span>
                      <span className={isRealAddress ? 'text-ink font-medium' : 'font-mono text-slate'}>
                        {contact.address}
                      </span>
                    </div>
                  </li>
                )}

                {contact?.hours && (
                  <li className="flex items-start gap-3">
                    <Clock className="w-5 h-5 text-red flex-shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <span className="block text-xs font-mono uppercase text-slate mb-0.5">
                        Operating Hours
                      </span>
                      <span className={isRealHours ? 'text-ink font-medium' : 'font-mono text-slate'}>
                        {contact.hours}
                      </span>
                    </div>
                  </li>
                )}
              </ul>

              {isRealResponse && contact?.responseTime && (
                <div className="mt-6 pt-6 border-t border-border/80 text-xs text-slate">
                  Response timing: {contact.responseTime}
                </div>
              )}
            </div>

            {/* What Happens Next Section */}
            <div className="p-8 rounded-xl bg-surface border border-border">
              <h2 className="font-heading text-xl font-bold text-ink mb-6">
                What Happens Next
              </h2>

              <ol className="space-y-6">
                <li className="flex gap-4">
                  <span className="w-7 h-7 rounded-full bg-silver-soft text-red font-mono text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                    1
                  </span>
                  <div>
                    <h3 className="font-heading text-sm font-bold text-ink mb-1">
                      Review
                    </h3>
                    <p className="text-slate text-xs sm:text-sm leading-relaxed">
                      Our engineering leads review your technical requirements and preliminary system boundaries.
                    </p>
                  </div>
                </li>

                <li className="flex gap-4">
                  <span className="w-7 h-7 rounded-full bg-silver-soft text-red font-mono text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                    2
                  </span>
                  <div>
                    <h3 className="font-heading text-sm font-bold text-ink mb-1">
                      Conversation
                    </h3>
                    <p className="text-slate text-xs sm:text-sm leading-relaxed">
                      We schedule a confidential technical scoping discussion to clarify parameters and access requirements.
                    </p>
                  </div>
                </li>

                <li className="flex gap-4">
                  <span className="w-7 h-7 rounded-full bg-silver-soft text-red font-mono text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                    3
                  </span>
                  <div>
                    <h3 className="font-heading text-sm font-bold text-ink mb-1">
                      Proposal
                    </h3>
                    <p className="text-slate text-xs sm:text-sm leading-relaxed">
                      We provide a comprehensive, itemized proposal detailing testing methodology, deliverables, and engagement terms.
                    </p>
                  </div>
                </li>
              </ol>
            </div>
          </div>
        </div>

        {/* FAQs scope 'contact' if non-empty */}
        {contactFaqs.length > 0 && (
          <div className="mt-20 pt-16 border-t border-border">
            <h2 className="font-heading text-2xl font-bold text-ink mb-8 text-center">
              Consultation & Scoping FAQs
            </h2>
            <FaqAccordion faqs={contactFaqs} />
          </div>
        )}
      </Container>
    </div>
  );
}
