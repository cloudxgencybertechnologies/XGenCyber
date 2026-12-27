import type {
  HomeHeroSetting,
  HomeTrustItemsSetting,
  HomeEngagementSetting,
  CompanyStorySetting,
  SiteContactSetting,
  PublicServiceCard,
  PublicServiceGroup,
  PublicFaq,
  PublicTeamMember,
} from '@site/shared';

/**
 * Fallback constants from docs/CONTENT.md used when settings or API endpoints are unreachable.
 * CLEARLY MARKED constants with bracket placeholders for owner-provided facts.
 * Absolutely no invented facts, statistics, prices, clients, or certifications.
 */

export const FALLBACK_TEAM: PublicTeamMember[] = [];

export const FALLBACK_COMPANY_STORY: CompanyStorySetting = {
  paragraphs: [
    '[COMPANY_STORY_PARAGRAPH_1: Detailed company background and mission to be provided by owner.]',
  ],
  facts: [],
};

export const FALLBACK_SITE_CONTACT: SiteContactSetting = {
  email: '[CONTACT_EMAIL]',
  phone: '[PHONE_NUMBER]',
  address: '[OFFICE_ADDRESS]',
  hours: '[OFFICE_HOURS]',
  responseTime: '[RESPONSE_TIME]',
};

export const FALLBACK_HOME_HERO: HomeHeroSetting = {
  label: 'CYBERSECURITY + AI',
  headlineParts: {
    regular: 'We build AI, and we keep it',
    italicAccent: 'secure.',
  },
  subtext: '[OWNER TO WRITE — one plain sentence about what the company does]',
  primaryCta: {
    label: 'Explore Services',
    href: '/services',
  },
  secondaryCta: {
    label: 'Talk to Us',
    href: '/contact',
  },
  note: '[CONSULTATION_NOTE]',
};

export const FALLBACK_HOME_TRUST_ITEMS: HomeTrustItemsSetting = [
  'Reports in plain language',
  'Clear scope before work starts',
  '[ITEM_3]',
  '[ITEM_4]',
];

export const FALLBACK_HOME_ENGAGEMENT: HomeEngagementSetting = {
  cards: [
    {
      name: 'Assessment',
      description: 'Scope-based pricing. Request a quote.',
      bullets: [
        'Time-boxed evaluation',
        'Detailed findings report with severity ratings',
        'Remediation advisory walkthrough',
      ],
      ctaLabel: 'Request Assessment Quote',
    },
    {
      name: 'Project',
      description: 'Scope-based pricing. Request a quote.',
      bullets: [
        'Defined milestones and deliverables',
        'Architecture and engineering sprints',
        'Handover documentation and code delivery',
      ],
      ctaLabel: 'Discuss Project Scope',
    },
    {
      name: 'Retainer',
      description: 'Scope-based pricing. Request a quote.',
      bullets: [
        'Ongoing security or AI advisory',
        'Scheduled recurring assessments',
        'Direct specialist engineering support',
      ],
      ctaLabel: 'Inquire About Retainers',
    },
    {
      name: 'Custom',
      description: 'Scope-based pricing. Request a quote.',
      bullets: [
        'Hybrid cybersecurity and AI workflows',
        'Custom tool development and integration',
        'Tailored organizational engagement',
      ],
      ctaLabel: 'Contact Engineering Team',
    },
  ],
};

export const FALLBACK_GROUPS: PublicServiceGroup[] = [
  { slug: 'assessments', name: 'Assessments', category: 'security', order: 1 },
  { slug: 'engineering', name: 'Engineering & Defense', category: 'security', order: 2 },
  { slug: 'advisory', name: 'Advisory & Response', category: 'security', order: 3 },
  { slug: 'ai-development', name: 'AI Engineering', category: 'ai', order: 1 },
  { slug: 'ai-security', name: 'AI Security & Alignment', category: 'ai', order: 2 },
];

export const FALLBACK_SERVICES: PublicServiceCard[] = [
  {
    title: 'Web Application Penetration Testing',
    slug: 'web-application-penetration-testing',
    category: 'security',
    group: { slug: 'assessments', name: 'Assessments' },
    summary: 'Comprehensive manual and automated testing of web applications against OWASP Top 10 vulnerabilities.',
    iconKey: 'globe',
    order: 1,
  },
  {
    title: 'Mobile App Penetration Testing',
    slug: 'mobile-app-penetration-testing',
    category: 'security',
    group: { slug: 'assessments', name: 'Assessments' },
    summary: 'In-depth assessment of iOS and Android applications, client-side storage, and API communication.',
    iconKey: 'smartphone',
    order: 2,
  },
  {
    title: 'Cloud Security Review',
    slug: 'cloud-security-review',
    category: 'security',
    group: { slug: 'assessments', name: 'Assessments' },
    summary: 'Configuration audit and architecture evaluation for AWS, Azure, and Google Cloud environments.',
    iconKey: 'cloud',
    order: 3,
  },
  {
    title: 'LLM Application Security Assessment',
    slug: 'llm-application-security-assessment',
    category: 'ai',
    group: { slug: 'ai-security', name: 'AI Security & Alignment' },
    summary: 'Prompt injection testing, data leakage analysis, and API safety evaluation for LLM-integrated apps.',
    iconKey: 'sparkles',
    order: 1,
  },
  {
    title: 'AI Agent & Workflow Engineering',
    slug: 'ai-agent-workflow-engineering',
    category: 'ai',
    group: { slug: 'ai-development', name: 'AI Engineering' },
    summary: 'Custom autonomous agent systems, tool integrations, and deterministic execution pipelines.',
    iconKey: 'bot',
    order: 2,
  },
];

export const FALLBACK_FAQS: PublicFaq[] = [
  {
    id: '000000000000000000000001',
    question: 'What is the difference between a vulnerability assessment and a penetration test?',
    answer: '[ANSWER PENDING OWNER INPUT: A vulnerability assessment identifies potential weaknesses, whereas a penetration test actively exploits them to determine real-world impact and business risk.]',
    scope: 'home',
    order: 1,
  },
  {
    id: '000000000000000000000002',
    question: 'How long does a penetration test take?',
    answer: '[ANSWER PENDING OWNER INPUT: Typically 1 to 3 weeks depending on the application surface area, scope, and target complexity.]',
    scope: 'home',
    order: 2,
  },
  {
    id: '000000000000000000000003',
    question: 'Do you work with early-stage startups or only enterprise clients?',
    answer: '[ANSWER PENDING OWNER INPUT: We work with organizations of all sizes, scoping engagements proportionally from initial architecture reviews to comprehensive enterprise audits.]',
    scope: 'home',
    order: 3,
  },
  {
    id: '000000000000000000000004',
    question: 'Who owns the custom code and AI systems built during an engagement?',
    answer: '[ANSWER PENDING OWNER INPUT: The client retains full ownership and intellectual property of all custom deliverables and code built for their project.]',
    scope: 'home',
    order: 4,
  },
  {
    id: '000000000000000000000005',
    question: 'How is confidential data and test access protected during engagements?',
    answer: '[ANSWER PENDING OWNER INPUT: All testing is conducted under strict NDAs using encrypted channels, least-privilege test credentials, and zero retention of sensitive customer records.]',
    scope: 'home',
    order: 5,
  },
];
