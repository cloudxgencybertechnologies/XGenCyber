import type { LeadStatus } from '../../api/client.js';

export function formatStatusBadge(status: LeadStatus): { label: string; className: string } {
  switch (status) {
    case 'new':
      return { label: 'New', className: 'bg-accent-bg text-accent-text font-semibold' };
    case 'contacted':
      return { label: 'Contacted', className: 'bg-sand text-ink font-medium' };
    case 'qualified':
      return { label: 'Qualified', className: 'bg-success-bg text-success-text font-semibold' };
    case 'closed':
      return { label: 'Closed', className: 'bg-sand text-slate font-medium' };
    case 'spam':
      return { label: 'Spam', className: 'bg-error-bg text-error-text font-semibold' };
  }
}

/**
 * Builds a Date representing the end of the chosen day (23:59:59.999) in the browser's local time.
 * If dateStr already includes a time component ('T'), parses directly.
 */
export function buildLocalEndOfDay(dateStr: string): Date {
  if (dateStr.includes('T')) {
    return new Date(dateStr);
  }
  const parts = dateStr.split('-');
  const yStr = parts[0];
  const mStr = parts[1];
  const dStr = parts[2];
  if (parts.length === 3 && yStr !== undefined && mStr !== undefined && dStr !== undefined) {
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10) - 1;
    const day = parseInt(dStr, 10);
    if (!Number.isNaN(year) && !Number.isNaN(month) && !Number.isNaN(day)) {
      return new Date(year, month, day, 23, 59, 59, 999);
    }
  }
  return new Date(`${dateStr}T23:59:59.999`);
}
