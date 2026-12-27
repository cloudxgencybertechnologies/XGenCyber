export interface ServiceCategoryDefinition {
  readonly key: 'security' | 'ai';
  readonly title: string;
  readonly description: string;
}

export const serviceCategories = [
  {
    key: 'security',
    title: 'Cybersecurity Services',
    description:
      'Rigorous technical assessments, penetration testing, and architectural reviews designed to secure digital assets and critical systems.',
  },
  {
    key: 'ai',
    title: 'AI Solutions',
    description:
      'Custom conversational agents, workflow automation, and enterprise retrieval systems built for reliability and real operational impact.',
  },
] as const;

export type ServiceCategoryItem = (typeof serviceCategories)[number];
export type ServiceCategoryKey = ServiceCategoryItem['key'];

export const serviceCategoryMap: Record<ServiceCategoryKey, ServiceCategoryItem> = {
  security: serviceCategories[0],
  ai: serviceCategories[1],
};

export function getServiceCategory(key: ServiceCategoryKey): ServiceCategoryItem {
  return serviceCategoryMap[key];
}

/**
 * Backward compatibility alias for existing callers/tests.
 */
export const categories = Object.assign(
  [serviceCategories[0], serviceCategories[1]] as const,
  serviceCategoryMap
);

export type CategoryLookup = typeof serviceCategoryMap;
export type CategoriesWithLookup = typeof categories;
