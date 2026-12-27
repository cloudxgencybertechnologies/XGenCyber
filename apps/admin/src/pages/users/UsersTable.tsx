import React from 'react';
import type { SafeUser } from '@site/shared';
import { UserStatusControl } from './UserStatusControl.js';
import { ResetMfaControl } from './ResetMfaControl.js';

export interface UsersTableProps {
  users: SafeUser[];
  currentUserId?: string;
  onStatusUpdated?: () => void;
  announce?: (message: string) => void;
  renderActions?: (user: SafeUser) => React.ReactNode;
}

function formatDateTime(dateVal: Date | string | null | undefined): string {
  if (!dateVal) return 'Never';
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return 'Never';
  return d.toLocaleString();
}

function formatDate(dateVal: Date | string): string {
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString();
}

export function UsersTable({
  users,
  currentUserId,
  onStatusUpdated,
  announce,
  renderActions,
}: UsersTableProps): React.JSX.Element {
  const activeAdminCount = users.filter((u) => u.role === 'admin' && u.isActive).length;
  return (
    <div className="overflow-x-auto w-full rounded-[var(--radius-card)] border border-border bg-white shadow-xs">
      <table className="w-full text-left text-sm text-ink border-collapse">
        <caption className="sr-only">Administrative users</caption>
        <thead className="border-b border-border bg-sand/40 text-xs uppercase font-semibold text-slate">
          <tr>
            <th scope="col" className="px-4 py-3 min-h-[44px]">Name</th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">Email</th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">Role</th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">Status</th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">Last sign-in</th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">Created</th>
            <th scope="col" className="px-4 py-3 min-h-[44px] text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {users.map((user) => {
            const isSelf = Boolean(currentUserId && currentUserId === user.id);
            const createdStr = formatDate(user.createdAt);
            const lastLoginStr = formatDateTime(user.lastLoginAt);

            return (
              <tr key={user.id} className="hover:bg-sand/20 transition-colors">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-ink">{user.name}</span>
                    {isSelf && (
                      <span className="text-xs font-mono text-slate font-normal">
                        (you)
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 text-slate font-mono text-xs">
                  {user.email}
                </td>
                <td className="px-4 py-3 text-slate capitalize">
                  {user.role}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {user.isActive ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-semibold bg-success-bg text-success-text">
                      Active
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-medium bg-sand text-slate border border-border">
                      Inactive
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate whitespace-nowrap text-xs">
                  {user.lastLoginAt ? (
                    <time dateTime={new Date(user.lastLoginAt).toISOString()}>
                      {lastLoginStr}
                    </time>
                  ) : (
                    <span>Never</span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate whitespace-nowrap text-xs">
                  <time dateTime={new Date(user.createdAt).toISOString()}>
                    {createdStr}
                  </time>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {renderActions ? (
                    renderActions(user)
                  ) : (
                    <div className="flex items-center justify-end gap-3">
                      <ResetMfaControl
                        user={user}
                        isSelf={isSelf}
                        onUpdated={onStatusUpdated ?? (() => {})}
                        announce={announce ?? (() => {})}
                      />
                      <UserStatusControl
                        user={user}
                        isSelf={isSelf}
                        isLastActiveAdmin={user.role === 'admin' && user.isActive && activeAdminCount <= 1}
                        onStatusUpdated={onStatusUpdated ?? (() => {})}
                        announce={announce ?? (() => {})}
                      />
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
