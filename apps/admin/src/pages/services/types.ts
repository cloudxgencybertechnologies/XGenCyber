import type { AdminServiceListItem } from '../../api/client.js';

export interface ActionTarget {
  service: AdminServiceListItem;
  action: 'publish' | 'unpublish' | 'delete';
}
