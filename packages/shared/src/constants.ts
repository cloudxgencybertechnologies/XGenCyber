export const Roles = ['admin', 'editor'] as const;
export type Role = (typeof Roles)[number];

export const Categories = ['security', 'ai'] as const;
export type Category = (typeof Categories)[number];

export const ServiceStatuses = ['draft', 'published'] as const;
export type ServiceStatus = (typeof ServiceStatuses)[number];

export const DownloadStatuses = ['draft', 'published'] as const;
export type DownloadStatus = (typeof DownloadStatuses)[number];

export const DownloadCategories = [
  'checklist',
  'guide',
  'template',
  'wordlist',
  'script',
  'scripts',
  'cheat-sheet',
  'tool',
  'other',
] as const;
export type DownloadCategory = (typeof DownloadCategories)[number];

export const AllowedDownloadExtensions = ['.pdf', '.txt', '.md', '.csv', '.zip', '.docx'] as const;
export type AllowedDownloadExtension = (typeof AllowedDownloadExtensions)[number];

export const DownloadMimeMap: Record<AllowedDownloadExtension, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
} as const;

export const BlogCategories = ['security-insights', 'ai', 'company-news', 'guides'] as const;
export type BlogCategory = (typeof BlogCategories)[number];

export const NewsCategories = [
  'threat-intel',
  'vulnerability',
  'industry',
  'exploit',
  'research',
] as const;
export type NewsCategory = (typeof NewsCategories)[number];

export const NewsCategoryLabels: Record<NewsCategory, string> = {
  'threat-intel': 'Threat Intel',
  'vulnerability': 'Vulnerability',
  'industry': 'Industry',
  'exploit': 'Exploit',
  'research': 'Research',
} as const;

export const NewsSeverities = ['critical', 'high', 'medium', 'low'] as const;
export type NewsSeverity = (typeof NewsSeverities)[number];

export const NewsSeverityLabels: Record<NewsSeverity, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
} as const;

export const NewsStatuses = ['draft', 'published'] as const;
export type NewsStatus = (typeof NewsStatuses)[number];

export const TestimonialStatuses = ['draft', 'published'] as const;
export type TestimonialStatus = (typeof TestimonialStatuses)[number];

export const GalleryCategories = [
  'company-events',
  'team',
  'office',
  'training-workshops',
  'other',
] as const;
export type GalleryCategory = (typeof GalleryCategories)[number];

export const GalleryCategoryLabels: Record<GalleryCategory, string> = {
  'company-events': 'Company Events',
  'team': 'Team',
  'office': 'Office',
  'training-workshops': 'Training & Workshops',
  'other': 'Other',
} as const;

export const GalleryStatuses = ['draft', 'published'] as const;
export type GalleryStatus = (typeof GalleryStatuses)[number];

export const AllowedGalleryExtensions = ['.png', '.jpg', '.jpeg', '.webp'] as const;
export type AllowedGalleryExtension = (typeof AllowedGalleryExtensions)[number];

export const GalleryImageMimeMap: Record<AllowedGalleryExtension, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
} as const;

export const PostStatuses = ['draft', 'published'] as const;
export type PostStatus = (typeof PostStatuses)[number];

export const AllowedCoverExtensions = ['.png', '.jpg', '.jpeg', '.webp'] as const;
export type AllowedCoverExtension = (typeof AllowedCoverExtensions)[number];

export const CoverImageMimeMap: Record<AllowedCoverExtension, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
} as const;

export const LeadStatuses = ['new', 'contacted', 'qualified', 'closed', 'spam'] as const;
export type LeadStatus = (typeof LeadStatuses)[number];

export const InterestCategories = ['security', 'ai', 'both', 'unsure'] as const;
export type InterestCategory = (typeof InterestCategories)[number];

export const FaqScopes = ['home', 'company', 'contact'] as const;
export type FaqScope = (typeof FaqScopes)[number];

export const IconKeys = [
  'globe',
  'smartphone',
  'cloud',
  'network',
  'siren',
  'scan-search',
  'graduation-cap',
  'users',
  'presentation',
  'swords',
  'wrench',
  'workflow',
  'bot',
  'sparkles',
  'mic',
  'layout-template',
  'code',
  'megaphone',
  'shield-check',
  'file-text',
] as const;
export type IconKey = (typeof IconKeys)[number];

const errorCodesList = [
  'VALIDATION_ERROR',
  'CAPTCHA_FAILED',
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
  'RATE_LIMITED',
  'INTERNAL',
  'SERVICE_UNAVAILABLE',
  'REAUTH_LIMIT_EXCEEDED',
  'INVALID_CURRENT_PASSWORD',
  'INVALID_PASSWORD',
  'MFA_REQUIRED',
  'CSRF_INVALID',
  'PRECONDITION_REQUIRED',
] as const;

export const ErrorCodes = Object.assign([...errorCodesList] as typeof errorCodesList, {
  VALIDATION_ERROR: 'VALIDATION_ERROR' as const,
  CAPTCHA_FAILED: 'CAPTCHA_FAILED' as const,
  UNAUTHENTICATED: 'UNAUTHENTICATED' as const,
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS' as const,
  FORBIDDEN: 'FORBIDDEN' as const,
  NOT_FOUND: 'NOT_FOUND' as const,
  CONFLICT: 'CONFLICT' as const,
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE' as const,
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE' as const,
  RATE_LIMITED: 'RATE_LIMITED' as const,
  INTERNAL: 'INTERNAL' as const,
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE' as const,
  REAUTH_LIMIT_EXCEEDED: 'REAUTH_LIMIT_EXCEEDED' as const,
  INVALID_CURRENT_PASSWORD: 'INVALID_CURRENT_PASSWORD' as const,
  INVALID_PASSWORD: 'INVALID_PASSWORD' as const,
  MFA_REQUIRED: 'MFA_REQUIRED' as const,
  CSRF_INVALID: 'CSRF_INVALID' as const,
  PRECONDITION_REQUIRED: 'PRECONDITION_REQUIRED' as const,
});

export type ErrorCode = (typeof errorCodesList)[number];
