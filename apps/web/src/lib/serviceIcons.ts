import type { ComponentType } from 'react';
import type { IconKey } from '@site/shared';
import {
  Globe,
  Smartphone,
  Cloud,
  Network,
  Siren,
  ScanSearch,
  GraduationCap,
  Users,
  Presentation,
  Swords,
  Wrench,
  Workflow,
  Bot,
  Sparkles,
  Mic,
  LayoutTemplate,
  Code,
  Megaphone,
  ShieldCheck,
  FileText,
  Shield,
} from 'lucide-react';

export type LucideIconComponent = ComponentType<{
  className?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
}>;

export const FALLBACK_ICON: LucideIconComponent = Shield;

export const serviceIconMap: Record<IconKey, LucideIconComponent> = {
  globe: Globe,
  smartphone: Smartphone,
  cloud: Cloud,
  network: Network,
  siren: Siren,
  'scan-search': ScanSearch,
  'graduation-cap': GraduationCap,
  users: Users,
  presentation: Presentation,
  swords: Swords,
  wrench: Wrench,
  workflow: Workflow,
  bot: Bot,
  sparkles: Sparkles,
  mic: Mic,
  'layout-template': LayoutTemplate,
  code: Code,
  megaphone: Megaphone,
  'shield-check': ShieldCheck,
  'file-text': FileText,
};

export function getServiceIcon(key?: string | null): LucideIconComponent {
  if (!key) return FALLBACK_ICON;
  return serviceIconMap[key as IconKey] ?? FALLBACK_ICON;
}
