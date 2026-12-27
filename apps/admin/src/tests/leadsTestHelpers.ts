import type { AdminLeadListItem } from '@site/shared';

export const mockLeads: AdminLeadListItem[] = [
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    createdAt: new Date('2026-10-15T12:00:00.000Z'),
    name: 'Alice Smith',
    email: 'alice@example.com',
    company: 'Alpha Corp',
    interestCategory: 'security',
    serviceTitleSnapshot: 'Pentest Service',
    status: 'new',
    revision: 0,
    noteCount: 2,
  },
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d2',
    createdAt: new Date('2026-10-14T09:30:00.000Z'),
    name: 'Bob Jones',
    email: 'bob@example.com',
    company: null,
    interestCategory: 'ai',
    serviceTitleSnapshot: null,
    status: 'qualified',
    revision: 1,
    noteCount: 0,
  },
];
