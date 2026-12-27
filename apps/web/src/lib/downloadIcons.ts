import {
  Shield,
  Code,
  Terminal,
  FileText,
  Database,
  Archive,
  ListChecks,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export type DownloadIconKey =
  | 'shield'
  | 'code'
  | 'terminal'
  | 'document'
  | 'database'
  | 'archive'
  | 'checklist'
  | 'tool';

export const DOWNLOAD_ICON_MAP: Record<DownloadIconKey, LucideIcon> = {
  shield: Shield,
  code: Code,
  terminal: Terminal,
  document: FileText,
  database: Database,
  archive: Archive,
  checklist: ListChecks,
  tool: Wrench,
};

export function getDownloadIcon(iconKey?: string): LucideIcon {
  if (iconKey && Object.prototype.hasOwnProperty.call(DOWNLOAD_ICON_MAP, iconKey)) {
    return DOWNLOAD_ICON_MAP[iconKey as DownloadIconKey];
  }
  return Shield;
}

export function getCategoryDefaultIcon(category: string): LucideIcon {
  switch (category) {
    case 'checklist':
      return ListChecks;
    case 'guide':
      return Shield;
    case 'template':
      return FileText;
    case 'wordlist':
      return Database;
    case 'script':
    case 'scripts':
      return Code;
    case 'tool':
      return Wrench;
    case 'cheat-sheet':
      return Terminal;
    default:
      return Shield;
  }
}
