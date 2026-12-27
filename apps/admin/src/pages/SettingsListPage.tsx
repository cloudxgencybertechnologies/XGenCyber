import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getSetting, type SettingKey } from '../api/client.js';
import { Alert } from '../components/common/Alert.js';
import { Button } from '../components/common/Button.js';

export interface SettingMetadata {
  key: SettingKey;
  label: string;
  description: string;
}

export const SETTINGS_METADATA: SettingMetadata[] = [
  {
    key: 'site.contact',
    label: 'Contact & Support',
    description: 'Primary email, phone, physical address, business hours, and SLA response time',
  },
  {
    key: 'site.social',
    label: 'Social Media Links',
    description: 'Official links for LinkedIn, GitHub, and X (Twitter)',
  },
  {
    key: 'site.notifications',
    label: 'Lead Notifications',
    description: 'Administrator email addresses receiving contact and quote form submissions',
  },
  {
    key: 'home.hero',
    label: 'Homepage Hero Banner',
    description: 'Headline, italic accent, subtext, CTA action buttons, and announcement note',
  },
  {
    key: 'home.trustItems',
    label: 'Homepage Trust Badges',
    description: 'Four trust statements displayed across the homepage hero section',
  },
  {
    key: 'home.engagement',
    label: 'Homepage Engagement Models',
    description: 'Engagement cards highlighting consulting offerings and bullet points',
  },
  {
    key: 'company.story',
    label: 'Company Story & Facts',
    description: 'Company narrative paragraphs and key company metric callouts',
  },
];

export type SettingStatus = 'configured' | 'not_set' | 'needs_repair' | 'failed';

export interface SettingRowState {
  key: SettingKey;
  status: SettingStatus;
  revision: number | null;
  loading: boolean;
  error?: string;
}

export function SettingsListPage(): React.JSX.Element {
  const [rows, setRows] = useState<Record<SettingKey, SettingRowState>>(() => {
    const initial: Partial<Record<SettingKey, SettingRowState>> = {};
    for (const meta of SETTINGS_METADATA) {
      initial[meta.key] = {
        key: meta.key,
        status: 'not_set',
        revision: null,
        loading: true,
      };
    }
    return initial as Record<SettingKey, SettingRowState>;
  });

  const [initialLoading, setInitialLoading] = useState(true);

  const fetchRow = useCallback(async (key: SettingKey) => {
    setRows((prev) => ({
      ...prev,
      [key]: { ...prev[key], loading: true, error: undefined },
    }));

    try {
      const res = await getSetting(key);
      if (res.status === 'found') {
        const isCorrupted = res.data.corrupted === true;
        setRows((prev) => ({
          ...prev,
          [key]: {
            key,
            status: isCorrupted ? 'needs_repair' : 'configured',
            revision: res.data.revision,
            loading: false,
          },
        }));
      } else {
        setRows((prev) => ({
          ...prev,
          [key]: {
            key,
            status: 'not_set',
            revision: null,
            loading: false,
          },
        }));
      }
    } catch (err) {
      setRows((prev) => ({
        ...prev,
        [key]: {
          key,
          status: 'failed',
          revision: null,
          loading: false,
          error: err instanceof Error ? err.message : 'Failed to load setting',
        },
      }));
    }
  }, []);

  const fetchAll = useCallback(async () => {
    setInitialLoading(true);
    await Promise.allSettled(
      SETTINGS_METADATA.map(async (meta) => {
        try {
          const res = await getSetting(meta.key);
          if (res.status === 'found') {
            const isCorrupted = res.data.corrupted === true;
            setRows((prev) => ({
              ...prev,
              [meta.key]: {
                key: meta.key,
                status: isCorrupted ? 'needs_repair' : 'configured',
                revision: res.data.revision,
                loading: false,
              },
            }));
          } else {
            setRows((prev) => ({
              ...prev,
              [meta.key]: {
                key: meta.key,
                status: 'not_set',
                revision: null,
                loading: false,
              },
            }));
          }
        } catch (err) {
          setRows((prev) => ({
            ...prev,
            [meta.key]: {
              key: meta.key,
              status: 'failed',
              revision: null,
              loading: false,
              error: err instanceof Error ? err.message : 'Failed to load setting',
            },
          }));
        }
      }),
    );
    setInitialLoading(false);
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const allFailed = !initialLoading && SETTINGS_METADATA.every((m) => rows[m.key]?.status === 'failed');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink font-sans">
            Content Settings
          </h1>
          <p className="mt-1 text-sm text-slate font-sans">
            Manage site-wide content, marketing banners, and administrative notification rules.
          </p>
        </div>
      </div>

      {allFailed ? (
        <div className="space-y-4">
          <Alert variant="danger">
            Unable to connect to the settings service. Please check your network connection and retry.
          </Alert>
          <Button variant="secondary" onClick={() => void fetchAll()}>
            Retry loading settings
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-card)] border border-border bg-white shadow-xs">
          <table className="w-full text-left border-collapse text-sm font-sans" aria-busy={initialLoading}>
            <caption className="sr-only">Site content and configuration settings</caption>
            <thead className="border-b border-border bg-cream text-xs uppercase font-semibold text-slate">
              <tr>
                <th scope="col" className="px-4 py-3.5">Setting</th>
                <th scope="col" className="px-4 py-3.5 hidden sm:table-cell">Key</th>
                <th scope="col" className="px-4 py-3.5">Status</th>
                <th scope="col" className="px-4 py-3.5 text-center">Revision</th>
                <th scope="col" className="px-4 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {SETTINGS_METADATA.map((meta) => {
                const row = rows[meta.key];
                const isRowLoading = row?.loading;

                return (
                  <tr key={meta.key} className="hover:bg-cream/40 transition-colors">
                    <td className="px-4 py-3.5 max-w-xs sm:max-w-md">
                      <div className="font-medium text-ink">{meta.label}</div>
                      <div className="text-xs text-slate mt-0.5">{meta.description}</div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate hidden sm:table-cell">
                      {meta.key}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {isRowLoading ? (
                        <span className="inline-block h-4 w-16 bg-cream animate-pulse rounded-[var(--radius-badge)]" />
                      ) : row?.status === 'configured' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-semibold bg-success-bg text-success-text uppercase tracking-wide">
                          Configured
                        </span>
                      ) : row?.status === 'needs_repair' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-semibold bg-danger-bg text-danger-text uppercase tracking-wide">
                          Needs repair
                        </span>
                      ) : row?.status === 'failed' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-semibold bg-warn-bg text-warn-text uppercase tracking-wide">
                          Failed to load
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-semibold bg-soft-blue text-slate uppercase tracking-wide">
                          Not set
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-center font-mono text-xs text-slate whitespace-nowrap">
                      {isRowLoading ? (
                        <span className="inline-block h-4 w-6 bg-cream animate-pulse rounded" />
                      ) : row?.revision !== null && row?.revision !== undefined ? (
                        row.revision
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {isRowLoading ? (
                        <span className="inline-block h-8 w-14 bg-cream animate-pulse rounded" />
                      ) : row?.status === 'failed' ? (
                        <button
                          type="button"
                          onClick={() => void fetchRow(meta.key)}
                          aria-label={`Retry loading ${meta.key}`}
                          className="inline-flex items-center justify-center text-xs font-medium text-blue hover:text-blue-hover min-h-[44px] min-w-[44px] px-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue"
                        >
                          Retry
                        </button>
                      ) : (
                        <Link
                          to={`/settings/${meta.key}`}
                          aria-label={`${row?.status === 'not_set' ? 'Create' : 'Edit'} ${meta.key}`}
                          className="inline-flex items-center justify-center text-xs font-medium text-blue hover:text-blue-hover min-h-[44px] min-w-[44px] px-2 rounded-[var(--radius-btn)] hover:bg-soft-blue transition-colors focus-visible:outline-2 focus-visible:outline-blue"
                        >
                          {row?.status === 'not_set' ? 'Create' : 'Edit'}
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
