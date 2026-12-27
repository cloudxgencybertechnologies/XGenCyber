import React from 'react';
import { MessageSquare } from 'lucide-react';

export interface ServiceSidebarCardProps {
  title: string;
  summary: string | null;
}

export function ServiceSidebarCard({ title, summary }: ServiceSidebarCardProps) {
  return (
    <div className="p-6 rounded-xl bg-white border border-border shadow-sm">
      <div className="w-10 h-10 rounded-lg bg-silver-soft text-red flex items-center justify-center mb-4">
        <MessageSquare className="w-5 h-5 text-red" aria-hidden="true" />
      </div>
      <h2 className="font-heading text-xl font-bold text-ink mb-2">
        Discuss this service
      </h2>
      <p className="text-slate text-sm leading-relaxed mb-6">
        {summary
          ? `Tell us what you need for ${title}. We reply by email to agree a scope.`
          : `Discuss timeline, scope, and technical parameters for ${title}.`}
      </p>

      <a
        href="#inquire"
        className="w-full inline-flex items-center justify-center min-h-[44px] px-5 py-3 rounded-btn bg-red text-white text-sm font-medium hover:bg-red-hover focus:outline-none focus:ring-2 focus:ring-red focus:ring-offset-2 transition-colors"
      >
        Request a Scoping Call
      </a>
    </div>
  );
}

