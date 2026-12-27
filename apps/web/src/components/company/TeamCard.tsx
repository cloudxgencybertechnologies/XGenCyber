import React from 'react';
import type { PublicTeamMember } from '@site/shared';

export interface TeamCardProps {
  member: PublicTeamMember;
}

export function TeamCard({ member }: TeamCardProps) {
  return (
    <div className="flex flex-col p-6 rounded-xl bg-white border border-border shadow-xs">
      <div className="flex items-center gap-4 mb-4">
        <div className="w-12 h-12 rounded-full bg-silver-soft text-red font-mono font-bold text-base flex items-center justify-center flex-shrink-0">
          {member.initials}
        </div>
        <div>
          <h3 className="font-heading text-lg font-bold text-ink">
            {member.name}
          </h3>
          <p className="text-slate text-sm font-medium">
            {member.roleTitle}
          </p>
        </div>
      </div>

      <p className="text-slate text-sm leading-relaxed mb-4 flex-1">
        {member.bio}
      </p>

      {member.credentials && member.credentials.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-3 border-t border-border/60">
          {member.credentials.map((cred, idx) => (
            <span
              key={idx}
              className="font-mono text-xs text-ink bg-surface px-2 py-0.5 rounded border border-border"
            >
              {cred}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
