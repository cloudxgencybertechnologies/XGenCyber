import React from 'react';
import type { Metadata } from 'next';
import type { PublicDownloadItem } from '@site/shared';
import { siteConfig } from '../../config/site';
import { getPublicDownloads } from '../../lib/downloadsApi';
import { DownloadsBrowser } from '../../components/downloads/DownloadsBrowser';

export function generateDownloadsMetadata(items: PublicDownloadItem[]): Metadata {
  const isIndexable = items.length > 0;

  return {
    title: 'Free Downloads',
    description: `Free checklists, templates and reference material from ${siteConfig.siteName}.`,
    alternates: {
      canonical: `${siteConfig.siteUrl}/downloads`,
    },
    robots: isIndexable
      ? { index: true, follow: true }
      : { index: false, follow: false },
    openGraph: {
      title: 'Free Downloads',
      description: `Free checklists, templates and reference material from ${siteConfig.siteName}.`,
      url: `${siteConfig.siteUrl}/downloads`,
      type: 'website',
    },
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const res = await getPublicDownloads();
  const items = res.ok ? res.data : [];
  return generateDownloadsMetadata(items);
}

export default async function DownloadsPage() {
  const res = await getPublicDownloads();
  const items = res.ok ? res.data : [];
  return <DownloadsBrowser items={items} />;
}
