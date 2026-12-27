import React from 'react';
import {
  Target,
  Layers,
  ShieldCheck,
  FileText,
  ScanSearch,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';

const STEP_ICONS = [Target, Layers, ShieldCheck, FileText, ScanSearch, CheckCircle2];

export interface StepCardProps {
  stepNumber: number;
  title: string;
  description: string;
  isLast?: boolean;
  showArrow?: boolean;
}

export function StepCard({
  stepNumber,
  title,
  description,
  isLast = false,
  showArrow = false,
}: StepCardProps) {
  const IconComponent = STEP_ICONS[(stepNumber - 1) % STEP_ICONS.length] ?? Target;
  const formattedNumber = String(stepNumber).padStart(2, '0');

  return (
    <div className="relative flex-1 flex flex-col p-6 rounded-xl bg-white border border-border hover:border-red/50 transition-all shadow-xs">
      <div className="flex items-center justify-between mb-4">
        <span
          className="w-8 h-8 rounded-full bg-silver-soft text-red font-mono text-xs font-bold flex items-center justify-center flex-shrink-0"
          aria-hidden="true"
        >
          {formattedNumber}
        </span>
        <div
          className="w-8 h-8 rounded-lg bg-surface text-slate flex items-center justify-center flex-shrink-0"
          aria-hidden="true"
        >
          <IconComponent className="w-4 h-4" />
        </div>
      </div>

      <h3 className="font-heading text-lg font-bold text-ink mb-2">
        {title}
      </h3>
      <p className="text-slate text-sm leading-relaxed flex-1">
        {description}
      </p>

      {showArrow && !isLast && (
        <div
          className="hidden lg:flex absolute -right-3 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-surface border border-border items-center justify-center text-red shadow-xs pointer-events-none"
          aria-hidden="true"
        >
          <ArrowRight className="w-3.5 h-3.5" />
        </div>
      )}
    </div>
  );
}
