import React from 'react';
import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { siteConfig } from '../config/site';
import { inter, instrumentSerif, jetbrainsMono } from './fonts';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { safeJsonLd } from '../lib/safeJsonLd';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#0A0A0C',
};

export const metadata: Metadata = {
  title: {
    default: `${siteConfig.siteName} — Cybersecurity & AI Solutions`,
    template: `%s | ${siteConfig.siteName}`,
  },
  description: siteConfig.description,
  metadataBase: new URL(siteConfig.siteUrl),
  openGraph: {
    title: `${siteConfig.siteName} — Cybersecurity & AI Solutions`,
    description: siteConfig.description,
    url: siteConfig.siteUrl,
    siteName: siteConfig.siteName,
    locale: 'en_US',
    type: 'website',
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Read nonce injected by proxy.ts
  const headersList = await headers();
  const nonce = headersList.get('x-nonce') ?? undefined;

  const organizationJsonLd = safeJsonLd({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: siteConfig.siteName,
    url: siteConfig.siteUrl,
    description: siteConfig.description,
  });

  return (
    <html
      lang="en"
      className={`${inter.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-surface text-ink flex flex-col font-sans antialiased">
        {/* Skip to main content landmark link */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-red focus:text-white focus:rounded focus:outline-none focus:ring-2 focus:ring-silver-soft"
        >
          Skip to main content
        </a>

        {/* Organization JSON-LD with nonce and safeJsonLd child */}
        <script type="application/ld+json" nonce={nonce}>
          {organizationJsonLd}
        </script>

        <Navbar />

        <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>

        <Footer />
      </body>
    </html>
  );
}
