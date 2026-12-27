/**
 * Central site configuration.
 * Brand Identity per M12-18: Official company brand "XGenCyber Technologies".
 */

export const siteConfig = {
  siteName: 'XGenCyber Technologies',
  shortName: 'XGenCyber',
  brandPrefix: 'XGen',
  brandAccent: 'Cyber',
  brandSuffix: 'TECHNOLOGIES',
  tagline: 'Secure Today. Safer Tomorrow.',
  description: 'Cybersecurity and AI services.',
  siteUrl: process.env['NEXT_PUBLIC_SITE_URL'] || 'http://localhost:3000',
  links: {
    services: '/services',
    company: '/company',
    contact: '/contact',
    resources: '/resources',
    privacy: '/privacy',
    terms: '/terms',
    securityTxt: '/.well-known/security.txt',
  },
} as const;

export type SiteConfig = typeof siteConfig;
