// Retained for test utility: apps/admin/src/tests/layout.test.tsx actively tests routing unbuilt screens to ComingSoonPage
import React from 'react';

export interface ComingSoonPageProps {
  title: string;
  description?: string;
}

export function ComingSoonPage({
  title,
  description = 'This section will be available in an upcoming milestone.',
}: ComingSoonPageProps): React.JSX.Element {
  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
        <p className="mt-1 text-sm text-slate">{description}</p>
      </div>

      <div className="rounded-[var(--radius-card)] border border-border bg-white p-8 sm:p-12 text-center shadow-xs">
        <span className="inline-flex items-center rounded-[var(--radius-badge)] bg-sand px-3 py-1 text-xs font-semibold text-slate uppercase tracking-wider">
          Coming Soon
        </span>
        <h2 className="mt-4 text-lg font-semibold text-ink">{title} Management</h2>
        <p className="mt-2 text-sm text-slate max-w-md mx-auto">
          This administration section will be assembled in milestones M8d–M8g.
        </p>
      </div>
    </div>
  );
}
