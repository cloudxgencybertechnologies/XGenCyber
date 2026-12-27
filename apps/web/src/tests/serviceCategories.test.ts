import { describe, it, expect } from 'vitest';
import {
  categories,
  serviceCategories,
  getServiceCategory,
} from '../lib/serviceCategories';

describe('ITEM B: Service categories single source of truth', () => {
  it('exports categories matching the definitions from services/page.tsx', () => {
    expect(Array.isArray(categories)).toBe(true);
    expect(categories).toHaveLength(2);

    const security = categories.find((c) => c.key === 'security');
    const ai = categories.find((c) => c.key === 'ai');

    expect(security).toBeDefined();
    expect(security?.title).toBe('Cybersecurity Services');
    expect(security?.description).toBe(
      'Rigorous technical assessments, penetration testing, and architectural reviews designed to secure digital assets and critical systems.'
    );

    expect(ai).toBeDefined();
    expect(ai?.title).toBe('AI Solutions');
    expect(ai?.description).toBe(
      'Custom conversational agents, workflow automation, and enterprise retrieval systems built for reliability and real operational impact.'
    );

    // Also supports keyed access categories.security and categories.ai
    expect(categories.security).toEqual(security);
    expect(categories.ai).toEqual(ai);
    expect(categories.ai.description).toBe(
      'Custom conversational agents, workflow automation, and enterprise retrieval systems built for reliability and real operational impact.'
    );
  });

  it('exports a plain typed readonly array serviceCategories and a typed getServiceCategory lookup', () => {
    expect(Array.isArray(serviceCategories)).toBe(true);
    expect(serviceCategories).toHaveLength(2);
    expect(serviceCategories[0].key).toBe('security');
    expect(serviceCategories[1].key).toBe('ai');

    const sec = getServiceCategory('security');
    expect(sec.key).toBe('security');
    expect(sec.title).toBe('Cybersecurity Services');

    const ai = getServiceCategory('ai');
    expect(ai.key).toBe('ai');
    expect(ai.title).toBe('AI Solutions');
  });
});

