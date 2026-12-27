import { describe, it, expect } from 'vitest';
import { getIpIdentity } from '../lib/ipIdentity.js';
import { getIpSubnet } from '../services/throttle.js';

describe('IP Identity (D5)', () => {
  it('correctly maps IPv4 and IPv6 vectors per specification', () => {
    // IPv4 exact
    expect(getIpIdentity('203.0.113.5')).toBe('203.0.113.5');
    // IPv4-mapped IPv6
    expect(getIpIdentity('::ffff:203.0.113.5')).toBe('203.0.113.5');
    // IPv6 /48 with correct expansion and zero suppression
    expect(getIpIdentity('2001:db8::1')).toBe('2001:db8:0::/48');
    expect(getIpIdentity('2001:0db8:0001:0002:0003:0004:0005:0006')).toBe('2001:db8:1::/48');
    expect(getIpIdentity('::1')).toBe('0:0:0::/48');
    expect(getIpIdentity('2001:db8:abcd::')).toBe('2001:db8:abcd::/48');
    // IPv6 zone ID stripped
    expect(getIpIdentity('fe80::1%eth0')).toBe('fe80:0:0::/48');
  });

  it('throws on invalid IP address inputs', () => {
    expect(() => getIpIdentity('not-an-ip')).toThrow();
    expect(() => getIpIdentity('')).toThrow();
  });

  it('prints getIpSubnet("2001:db8::1") for read-only reporting', () => {
    const legacySubnet = getIpSubnet('2001:db8::1');
    // eslint-disable-next-line no-console
    console.log('GET_IP_SUBNET_OUTPUT:', legacySubnet);
    expect(legacySubnet).toBeDefined();
  });
});
