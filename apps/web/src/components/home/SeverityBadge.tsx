import React from 'react';

export type SeverityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export interface SeverityBadgeProps {
  level: SeverityLevel;
  className?: string;
}

const levelStyles: Record<SeverityLevel, string> = {
  CRITICAL: 'bg-danger-bg text-danger-text border-danger-text/20',
  HIGH: 'bg-warn-bg text-warn-text border-warn-text/20',
  MEDIUM: 'bg-info-bg text-info-text border-info-text/20',
  LOW: 'bg-surface text-slate border-border',
  INFO: 'bg-info-bg text-info-text border-info-text/20',
};

export function SeverityBadge({ level, className = '' }: SeverityBadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-semibold tracking-wide border uppercase ${levelStyles[level]} ${className}`}
    >
      {level}
    </span>
  );
}
