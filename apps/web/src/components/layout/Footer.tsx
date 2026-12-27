import React from 'react';
import Link from '../AppLink';
import { Container } from '../ui/Container';
import { Logo } from '../ui/Logo';
import { siteConfig } from '../../config/site';
import { getPublicServicesWithFallback, getSiteSocialSetting } from '../../lib/api';
import type { PublicServiceCard, SiteSocialSetting } from '@site/shared';

export interface FooterProps {
  services?: PublicServiceCard[];
  social?: SiteSocialSetting;
}

export async function Footer({ services: propServices, social: propSocial }: FooterProps = {}) {
  const currentYear = new Date().getFullYear();
  const services = propServices ?? (await getPublicServicesWithFallback());
  const social = propSocial !== undefined ? propSocial : (await getSiteSocialSetting());
  const isFallback = Boolean((services as { isFallback?: boolean })?.isFallback);
  const displayServices = isFallback ? [] : services.slice(0, 6);

  const hasSocial = Boolean(social && (social.github || social.linkedin || social.x));

  return (
    <footer role="contentinfo" className="bg-carbon text-white border-t border-line-dark">
      <Container className="py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 lg:gap-12 mb-12">
          {/* Brand Col */}
          <div className="md:col-span-1 flex flex-col gap-4">
            <Link
              href="/"
              className="inline-flex items-center text-white focus:outline-none focus:ring-2 focus:ring-silver rounded"
              aria-label={siteConfig.siteName}
            >
              <Logo height={28} />
            </Link>
            <p className="text-silver text-sm leading-relaxed">{siteConfig.tagline}</p>
          </div>

          {/* Services Col */}
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
              Services
            </h2>
            <ul className="space-y-2.5 text-sm">
              {displayServices.length === 0 ? (
                <li>
                  <Link
                    href="/services"
                    className="text-silver hover:text-white transition-colors focus:outline-none focus:ring-1 focus:ring-silver rounded"
                  >
                    View All Services &rarr;
                  </Link>
                </li>
              ) : (
                displayServices.map((service) => (
                  <li key={service.slug}>
                    <Link
                      href={`/services/${service.slug}`}
                      className="text-silver hover:text-white transition-colors focus:outline-none focus:ring-1 focus:ring-silver rounded"
                    >
                      {service.title}
                    </Link>
                  </li>
                ))
              )}
            </ul>
          </div>

          {/* Company Col */}
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
              Company
            </h2>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href="/company"
                  className="text-silver hover:text-white transition-colors focus:outline-none focus:ring-1 focus:ring-silver rounded"
                >
                  About Us
                </Link>
              </li>
              <li>
                <Link
                  href="/company#team"
                  className="text-silver hover:text-white transition-colors focus:outline-none focus:ring-1 focus:ring-silver rounded"
                >
                  Team
                </Link>
              </li>
              <li>
                <Link
                  href="/company#careers"
                  className="text-silver hover:text-white transition-colors focus:outline-none focus:ring-1 focus:ring-silver rounded"
                >
                  Careers
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="text-silver hover:text-white transition-colors focus:outline-none focus:ring-1 focus:ring-silver rounded"
                >
                  Contact & Inquiries
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal & Security Col */}
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
              Legal
            </h2>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href="/privacy"
                  className="text-silver hover:text-white transition-colors focus:outline-none focus:ring-1 focus:ring-silver rounded"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="text-silver hover:text-white transition-colors focus:outline-none focus:ring-1 focus:ring-silver rounded"
                >
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link
                  href="/.well-known/security.txt"
                  className="text-silver hover:text-white transition-colors focus:outline-none focus:ring-1 focus:ring-silver rounded"
                >
                  security.txt
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-line-dark/60 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <p className="text-steel">&copy; {currentYear} {siteConfig.siteName}. All rights reserved.</p>
          {hasSocial && (
            <div data-testid="social-links" className="flex items-center gap-6">
              {/* External social profile links use target="_blank" to preserve the user's browsing context on the marketing site, and rel="noopener noreferrer" to prevent reverse-tabnabbing security vulnerabilities */}
              {social?.github && (
                <a
                  href={social.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-silver hover:text-white transition-colors focus:outline-none focus:ring-1 focus:ring-silver rounded"
                >
                  GitHub
                </a>
              )}
              {social?.linkedin && (
                <a
                  href={social.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-silver hover:text-white transition-colors focus:outline-none focus:ring-1 focus:ring-silver rounded"
                >
                  LinkedIn
                </a>
              )}
              {social?.x && (
                <a
                  href={social.x}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-silver hover:text-white transition-colors focus:outline-none focus:ring-1 focus:ring-silver rounded"
                >
                  X
                </a>
              )}
            </div>
          )}
        </div>
      </Container>
    </footer>
  );
}
