import { describe, it, expect } from 'vitest';
import { IconKeys, type IconKey } from '@site/shared';
import { serviceIconMap, getServiceIcon, FALLBACK_ICON } from '../lib/serviceIcons';

describe('ITEM C: Service Icons static map', () => {
  it('maps every IconKey in IconKeys enum to a valid Lucide component', () => {
    expect(IconKeys.length).toBe(20);

    for (const key of IconKeys) {
      const IconComp = serviceIconMap[key];
      expect(IconComp, `Expected icon mapping for "${key}"`).toBeDefined();
      expect(typeof IconComp === 'function' || typeof IconComp === 'object').toBe(true);
    }
  });

  it('getServiceIcon returns mapped icon for known key and FALLBACK_ICON for unknown or undefined', () => {
    expect(getServiceIcon('globe')).toBe(serviceIconMap.globe);
    expect(getServiceIcon('shield-check')).toBe(serviceIconMap['shield-check']);

    expect(getServiceIcon('non-existent-key' as IconKey)).toBe(FALLBACK_ICON);
    expect(getServiceIcon(undefined)).toBe(FALLBACK_ICON);
    expect(getServiceIcon(null as unknown as IconKey)).toBe(FALLBACK_ICON);
  });
});
