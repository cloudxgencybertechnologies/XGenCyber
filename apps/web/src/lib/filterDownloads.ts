export interface FilterDownloadsCriteria {
  query?: string;
  category?: string;
  fileType?: string;
}

export interface FilterableDownload {
  title: string;
  description: string;
  category: string;
  fileType: string;
}

/**
 * Pure filter function for download items using AND logic across query, category, and fileType.
 */
export function filterDownloads<T extends FilterableDownload>(
  items: T[],
  criteria: FilterDownloadsCriteria,
): T[] {
  const query = criteria.query?.trim().toLowerCase() || '';
  const category = criteria.category && criteria.category !== 'all' ? criteria.category : null;
  const fileType = criteria.fileType && criteria.fileType !== 'all' ? criteria.fileType.toUpperCase() : null;

  return items.filter((item) => {
    if (category && item.category !== category) {
      return false;
    }
    if (fileType && item.fileType !== fileType) {
      return false;
    }
    if (query) {
      const matchTitle = item.title.toLowerCase().includes(query);
      const matchDesc = item.description.toLowerCase().includes(query);
      if (!matchTitle && !matchDesc) {
        return false;
      }
    }
    return true;
  });
}
