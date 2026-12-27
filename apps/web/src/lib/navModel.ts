import type { IconKey, PublicServiceCard, PublicServiceGroup } from '@site/shared';
import { serviceCategories } from './serviceCategories';

export interface NavServiceItem {
  title: string;
  slug: string;
  summary: string;
  iconKey: IconKey;
}

export interface NavCategory {
  key: 'security' | 'ai';
  title: string;
  columns: NavServiceItem[][];
}

export interface NavModel {
  categories: NavCategory[];
  featured: NavServiceItem[];
}

export interface BuildNavModelInput {
  services: PublicServiceCard[];
  groups: PublicServiceGroup[];
  isFallback?: boolean;
}

function projectService(service: PublicServiceCard): NavServiceItem {
  return {
    title: service.title,
    slug: service.slug,
    summary: service.summary,
    iconKey: service.iconKey,
  };
}

export function buildNavModel({ services, groups, isFallback }: BuildNavModelInput): NavModel {
  const isFallbackData = isFallback ?? Boolean((services as { isFallback?: boolean })?.isFallback);
  if (isFallbackData) {
    return {
      categories: [],
      featured: [],
    };
  }
  const categoryOrderMap = new Map<string, number>();
  serviceCategories.forEach((cat, idx) => {
    categoryOrderMap.set(cat.key, idx);
  });

  const groupLookup = new Map<string, PublicServiceGroup>();
  for (const group of groups) {
    groupLookup.set(group.slug, group);
  }

  // Stable comparator for services:
  // category order -> group.order -> service.order -> service.title
  const compareServices = (a: PublicServiceCard, b: PublicServiceCard): number => {
    const catA = categoryOrderMap.get(a.category) ?? 99;
    const catB = categoryOrderMap.get(b.category) ?? 99;
    if (catA !== catB) {
      return catA - catB;
    }

    const grpAOrder = groupLookup.get(a.group.slug)?.order ?? 0;
    const grpBOrder = groupLookup.get(b.group.slug)?.order ?? 0;
    if (grpAOrder !== grpBOrder) {
      return grpAOrder - grpBOrder;
    }

    if (a.group.slug !== b.group.slug) {
      const cmpGroup = a.group.slug.localeCompare(b.group.slug);
      if (cmpGroup !== 0) return cmpGroup;
    }

    if (a.order !== b.order) {
      return a.order - b.order;
    }

    return a.title.localeCompare(b.title);
  };

  // Group services by category
  const categories: NavCategory[] = [];

  for (const cat of serviceCategories) {
    const catServices = services
      .filter((s) => s.category === cat.key)
      .sort(compareServices);

    if (catServices.length === 0) {
      continue;
    }

    let columns: NavServiceItem[][];

    if (cat.key === 'security') {
      const splitIndex = Math.ceil(catServices.length / 2);
      const col1 = catServices.slice(0, splitIndex).slice(0, 8).map(projectService);
      const col2 = catServices.slice(splitIndex).slice(0, 8).map(projectService);
      columns = [col1, col2];
    } else {
      // AI or single column
      const col = catServices.slice(0, 8).map(projectService);
      columns = [col];
    }

    categories.push({
      key: cat.key,
      title: cat.title,
      columns,
    });
  }

  // Derive featured services:
  // First service (lowest order, tie by title) of each group,
  // groups ordered by category then group.order, cap 8.
  const sortedGroups = [...groups].sort((a, b) => {
    const catA = categoryOrderMap.get(a.category) ?? 99;
    const catB = categoryOrderMap.get(b.category) ?? 99;
    if (catA !== catB) {
      return catA - catB;
    }

    if (a.order !== b.order) {
      return a.order - b.order;
    }

    return a.slug.localeCompare(b.slug);
  });

  const featured: NavServiceItem[] = [];

  for (const group of sortedGroups) {
    const groupServices = services.filter((s) => s.group.slug === group.slug);
    if (groupServices.length === 0) {
      continue;
    }

    // Pick lowest order, tie by title
    const sorted = [...groupServices].sort((a, b) => {
      if (a.order !== b.order) {
        return a.order - b.order;
      }
      return a.title.localeCompare(b.title);
    });

    const first = sorted[0];
    if (first) {
      featured.push(projectService(first));
    }

    if (featured.length >= 8) {
      break;
    }
  }

  return {
    categories,
    featured,
  };
}
