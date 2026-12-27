import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.js';
import { ChangePasswordCard } from './profile/ChangePasswordCard.js';
import { ActiveSessionsCard } from './profile/ActiveSessionsCard.js';

export function ProfilePage(): React.JSX.Element {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-cream py-8 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              Account Security & Profile
            </h1>
            <p className="text-sm text-slate mt-1">
              {user ? `${user.name} (${user.email})` : 'Administrator Profile'}
            </p>
          </div>
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center rounded-[var(--radius-btn)] border border-border bg-white px-4 py-2 min-h-[44px] text-sm font-medium text-ink hover:bg-cream transition-colors focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2"
          >
            ← Back to Dashboard
          </Link>
        </div>

        {/* Change Password Card */}
        <ChangePasswordCard />

        {/* Active Sessions Card */}
        <ActiveSessionsCard />
      </div>
    </div>
  );
}
