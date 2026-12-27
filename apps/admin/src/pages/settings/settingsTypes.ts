import type {
  SettingKey,
  SiteContactSetting,
  SiteSocialSetting,
  SiteNotificationsSetting,
  HomeHeroSetting,
  HomeTrustItemsSetting,
  HomeEngagementSetting,
  CompanyStorySetting,
} from '@site/shared';

export interface SettingMetaInfo {
  key: SettingKey;
  title: string;
  description: string;
}

export const SETTING_META_MAP: Record<SettingKey, SettingMetaInfo> = {
  'site.contact': {
    key: 'site.contact',
    title: 'Contact & Support',
    description: 'Primary email, phone, physical address, business hours, and SLA response time.',
  },
  'site.social': {
    key: 'site.social',
    title: 'Social Media Links',
    description: 'Official links for LinkedIn, GitHub, and X (Twitter).',
  },
  'site.notifications': {
    key: 'site.notifications',
    title: 'Lead Notifications',
    description: 'Administrator email addresses receiving contact and quote form submissions.',
  },
  'home.hero': {
    key: 'home.hero',
    title: 'Homepage Hero Banner',
    description: 'Headline, italic accent, subtext, CTA action buttons, and announcement note.',
  },
  'home.trustItems': {
    key: 'home.trustItems',
    title: 'Homepage Trust Badges',
    description: 'Four trust statements displayed across the homepage hero section.',
  },
  'home.engagement': {
    key: 'home.engagement',
    title: 'Homepage Engagement Models',
    description: 'Engagement cards highlighting consulting offerings and bullet points.',
  },
  'company.story': {
    key: 'company.story',
    title: 'Company Story & Facts',
    description: 'Company narrative paragraphs and key company metric callouts.',
  },
};

export type AnySettingFormData =
  | SiteContactSetting
  | SiteSocialSetting
  | SiteNotificationsSetting
  | HomeHeroSetting
  | HomeTrustItemsSetting
  | HomeEngagementSetting
  | CompanyStorySetting;

export function getDefaultSettingData(key: SettingKey): unknown {
  switch (key) {
    case 'site.contact':
      return {
        email: '',
        phone: '',
        address: '',
        hours: '',
        responseTime: '',
      };
    case 'site.social':
      return {
        linkedin: '',
        github: '',
        x: '',
      };
    case 'site.notifications':
      return {
        leadRecipients: [''],
      };
    case 'home.hero':
      return {
        label: '',
        headlineParts: {
          regular: '',
          italicAccent: '',
          suffix: '',
        },
        subtext: '',
        primaryCta: { label: '', href: '' },
        secondaryCta: { label: '', href: '' },
        note: '',
      };
    case 'home.trustItems':
      return ['', '', '', ''];
    case 'home.engagement':
      return {
        cards: [
          {
            name: '',
            description: '',
            bullets: [''],
            ctaLabel: '',
          },
        ],
      };
    case 'company.story':
      return {
        paragraphs: [''],
        facts: [],
      };
  }
}
