import { describe, it, expect } from 'vitest';
import { buildNavModel } from '../lib/navModel';
import type { PublicServiceCard, PublicServiceGroup } from '@site/shared';

function mockSvc(slug: string, title: string, grp: string, order = 1, cat: 'security' | 'ai' = 'security'): PublicServiceCard {
  return {
    slug,
    title,
    category: cat,
    group: { slug: grp, name: grp },
    summary: `${title} summary`,
    iconKey: 'shield-check',
    order,
  };
}

function mockGrp(slug: string, order = 1, cat: 'security' | 'ai' = 'security'): PublicServiceGroup {
  return { slug, name: slug, category: cat, order };
}

describe('ITEM B: Navigation Model (pure, deterministic)', () => {
  it('projects only { title, slug, summary, iconKey } onto NavServiceItem', () => {
    const services = [mockSvc('sec-1', 'Security One', 'g1', 1, 'security')];
    const groups = [mockGrp('g1', 1, 'security')];

    const model = buildNavModel({ services, groups });
    const item = model.categories[0]?.columns[0]?.[0];
    expect(item).toEqual({
      title: 'Security One',
      slug: 'sec-1',
      summary: 'Security One summary',
      iconKey: 'shield-check',
    });
    expect(Object.keys(item!).sort()).toEqual(['iconKey', 'slug', 'summary', 'title']);
  });

  it('orders services: category order (security then ai), group.order, service.order, then title', () => {
    const groups = [
      mockGrp('g-sec-2', 2, 'security'),
      mockGrp('g-sec-1', 1, 'security'),
      mockGrp('g-ai-1', 1, 'ai'),
    ];
    const services = [
      mockSvc('ai-2', 'Zeta AI', 'g-ai-1', 2, 'ai'),
      mockSvc('sec-2-1', 'Beta Sec', 'g-sec-2', 1, 'security'),
      mockSvc('ai-1', 'Alpha AI', 'g-ai-1', 1, 'ai'),
      mockSvc('sec-1-2', 'Alpha Sec 2', 'g-sec-1', 2, 'security'),
      mockSvc('sec-1-1b', 'Bravo Sec 1', 'g-sec-1', 1, 'security'),
      mockSvc('sec-1-1a', 'Alpha Sec 1', 'g-sec-1', 1, 'security'),
    ];

    const model = buildNavModel({ services, groups });
    expect(model.categories.map((c) => c.key)).toEqual(['security', 'ai']);

    // Security: 4 items -> ceil(4/2) = 2 per column
    const [c1, c2] = model.categories[0]!.columns;
    expect(c1!.map((s) => s.slug)).toEqual(['sec-1-1a', 'sec-1-1b']);
    expect(c2!.map((s) => s.slug)).toEqual(['sec-1-2', 'sec-2-1']);

    // AI: 1 column
    expect(model.categories[1]!.columns[0]!.map((s) => s.slug)).toEqual(['ai-1', 'ai-2']);
  });

  it('splits security into 2 columns (ceil(n/2) in col 1, remainder in col 2) and caps each at 8', () => {
    const groups = [mockGrp('g1', 1, 'security')];
    const services = Array.from({ length: 19 }, (_, i) =>
      mockSvc(`s-${i + 1}`, `S ${String(i + 1).padStart(2, '0')}`, 'g1', i + 1, 'security')
    );

    const model = buildNavModel({ services, groups });
    const [col1, col2] = model.categories[0]!.columns;
    expect(col1).toHaveLength(8);
    expect(col1![0]!.slug).toBe('s-1');
    expect(col1![7]!.slug).toBe('s-8');
    expect(col2).toHaveLength(8);
    expect(col2![0]!.slug).toBe('s-11');
    expect(col2![7]!.slug).toBe('s-18');
  });

  it('places AI in 1 column capped at 8', () => {
    const groups = [mockGrp('g-ai', 1, 'ai')];
    const services = Array.from({ length: 12 }, (_, i) =>
      mockSvc(`ai-${i + 1}`, `AI ${i + 1}`, 'g-ai', i + 1, 'ai')
    );

    const model = buildNavModel({ services, groups });
    const [col] = model.categories[0]!.columns;
    expect(col).toHaveLength(8);
    expect(col![0]!.slug).toBe('ai-1');
    expect(col![7]!.slug).toBe('ai-8');
  });

  it('determines featured = first service of each group (lowest order, tie by title), groups ordered by category then group.order, cap 8', () => {
    const groups = [
      mockGrp('sg1', 1, 'security'),
      mockGrp('sg2', 2, 'security'),
      mockGrp('sg3', 3, 'security'),
      mockGrp('sg4', 4, 'security'),
      mockGrp('sg5', 5, 'security'),
      mockGrp('sg6', 6, 'security'),
      mockGrp('ag1', 1, 'ai'),
      mockGrp('ag2', 2, 'ai'),
      mockGrp('ag3', 3, 'ai'),
    ];

    const services = [
      mockSvc('sg1-b', 'Beta', 'sg1', 1, 'security'),
      mockSvc('sg1-a', 'Alpha', 'sg1', 1, 'security'),
      mockSvc('sg2-1', 'SG2', 'sg2', 5, 'security'),
      mockSvc('sg3-1', 'SG3', 'sg3', 1, 'security'),
      mockSvc('sg4-1', 'SG4', 'sg4', 1, 'security'),
      mockSvc('sg5-1', 'SG5', 'sg5', 1, 'security'),
      mockSvc('sg6-1', 'SG6', 'sg6', 1, 'security'),
      mockSvc('ag1-1', 'AG1', 'ag1', 1, 'ai'),
      mockSvc('ag2-1', 'AG2', 'ag2', 1, 'ai'),
      mockSvc('ag3-1', 'AG3', 'ag3', 1, 'ai'),
    ];

    const model = buildNavModel({ services, groups });
    expect(model.featured).toHaveLength(8);
    expect(model.featured.map((s) => s.slug)).toEqual([
      'sg1-a',
      'sg2-1',
      'sg3-1',
      'sg4-1',
      'sg5-1',
      'sg6-1',
      'ag1-1',
      'ag2-1',
    ]);
  });

  it('omits empty categories and handles fewer than 8 groups gracefully', () => {
    const groups = [mockGrp('sg1', 1, 'security'), mockGrp('ag-empty', 1, 'ai')];
    const services = [mockSvc('s1', 'Service 1', 'sg1', 1, 'security')];

    const model = buildNavModel({ services, groups });
    expect(model.categories).toHaveLength(1);
    expect(model.categories[0]!.key).toBe('security');
    expect(model.featured).toHaveLength(1);
    expect(model.featured[0]!.slug).toBe('s1');
  });


  it('is completely deterministic regardless of input order', () => {
    const groups = [mockGrp('g1', 1, 'security'), mockGrp('g2', 1, 'ai')];
    const services = [
      mockSvc('s-ai', 'AI Svc', 'g2', 1, 'ai'),
      mockSvc('s-sec', 'Sec Svc', 'g1', 1, 'security'),
    ];

    const m1 = buildNavModel({ services, groups });
    const m2 = buildNavModel({ services: [...services].reverse(), groups: [...groups].reverse() });
    expect(m1).toEqual(m2);
  });
});
