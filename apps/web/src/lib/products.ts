import rawProductsData from '../content/products.json';

export type ProductStatus = 'available' | 'beta' | 'in-development' | null;
export type ProductCta = 'contact' | 'demo';

export interface Product {
  slug: string;
  name: string;
  category?: string;
  description: string;
  status: ProductStatus;
  cta: ProductCta;
  icon: string;
  isDraftDescription?: boolean;
}

export interface ProductFilterGroup {
  id: string;
  label: string;
  categories: string[];
}

export const PRODUCT_FILTER_GROUPS: ProductFilterGroup[] = [
  { id: 'all', label: 'All', categories: [] },
  { id: 'ai-security', label: 'AI Security', categories: ['AI Security'] },
  { id: 'threat-intelligence', label: 'Threat Intelligence', categories: ['Threat Intelligence'] },
  { id: 'security-operations', label: 'Security Operations', categories: ['Security Operations'] },
  {
    id: 'incident-forensics',
    label: 'Incident Response & Forensics',
    categories: ['Incident Response', 'Digital Forensics'],
  },
  {
    id: 'risk-vulnerability',
    label: 'Risk & Vulnerability',
    categories: ['Risk Management', 'Vulnerability Management'],
  },
  {
    id: 'endpoint-data',
    label: 'Endpoint & Data Protection',
    categories: ['Endpoint Security', 'Security Tools', 'Data Security'],
  },
  { id: 'cloud-security', label: 'Cloud Security', categories: ['Cloud Security'] },
];

interface ProductsPayload {
  _readme?: string;
  products: Product[];
}

/**
 * Loads the raw list of all products defined in content/products.json.
 */
export function loadProducts(): Product[] {
  const data = rawProductsData as unknown as ProductsPayload;
  return data.products;
}

/**
 * Returns only published products (status !== null) in their original defined order.
 */
export function getPublishedProducts(productsList?: Product[]): Product[] {
  const list = productsList || loadProducts();
  return list.filter((p) => p.status !== null);
}

/**
 * Finds a single product by slug, regardless of publication status.
 */
export function getProductBySlug(
  slug: string,
  productsList?: Product[],
): Product | undefined {
  const list = productsList || loadProducts();
  return list.find((p) => p.slug === slug);
}

/**
 * Maps product status to human-readable UI label.
 */
export function statusLabel(status: ProductStatus): string {
  switch (status) {
    case 'available':
      return 'Available';
    case 'beta':
      return 'Beta';
    case 'in-development':
      return 'In development';
    default:
      return '';
  }
}
