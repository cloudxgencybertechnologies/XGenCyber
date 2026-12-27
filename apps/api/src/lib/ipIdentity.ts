import { isIPv4, isIPv6 } from 'node:net';
import { normalizeIp } from './crypto.js';

/**
 * Expands an IPv6 address string into an array of 8 full hextets (hex strings).
 */
function expandIPv6Hextets(ip: string): string[] {
  let address = ip;

  // Handle embedded IPv4 at the end (e.g. ::ffff:192.0.2.1)
  if (address.includes('.')) {
    const lastColon = address.lastIndexOf(':');
    const v4Part = address.slice(lastColon + 1);
    const v4Octets = v4Part.split('.').map((o) => parseInt(o, 10));
    if (v4Octets.length === 4 && v4Octets.every((o) => !isNaN(o) && o >= 0 && o <= 255)) {
      const h1 = ((v4Octets[0]! << 8) | v4Octets[1]!).toString(16);
      const h2 = ((v4Octets[2]! << 8) | v4Octets[3]!).toString(16);
      address = `${address.slice(0, lastColon)}:${h1}:${h2}`;
    }
  }

  if (address.includes('::')) {
    const [leftStr, rightStr] = address.split('::');
    const leftParts = leftStr ? leftStr.split(':') : [];
    const rightParts = rightStr ? rightStr.split(':') : [];
    const missingCount = 8 - (leftParts.length + rightParts.length);
    const zeroHextets = Array.from({ length: Math.max(0, missingCount) }, () => '0');
    return [...leftParts, ...zeroHextets, ...rightParts];
  }

  return address.split(':');
}

/**
 * Maps a client IP to its rate-limiting IP identity (D5):
 * - IPv4: exact string (e.g. "203.0.113.5")
 * - IPv6: /48 subnet with leading zeros removed from each of the first three hextets (e.g. "2001:db8:0::/48")
 * - Strips IPv4-mapped prefix and zone IDs
 * - Throws on invalid IP
 */
export function getIpIdentity(rawIp: string): string {
  if (typeof rawIp !== 'string' || rawIp.trim().length === 0) {
    throw new Error('Invalid IP address: empty string');
  }

  let ip = normalizeIp(rawIp);

  // Strip zone ID if present (%eth0, %1, etc.)
  if (ip.includes('%')) {
    ip = ip.split('%')[0]!;
  }

  if (isIPv4(ip)) {
    return ip;
  }

  if (isIPv6(ip)) {
    const hextets = expandIPv6Hextets(ip);
    if (hextets.length < 3) {
      throw new Error(`Malformed IPv6 address: ${rawIp}`);
    }
    const h0 = parseInt(hextets[0]!, 16).toString(16);
    const h1 = parseInt(hextets[1]!, 16).toString(16);
    const h2 = parseInt(hextets[2]!, 16).toString(16);
    return `${h0}:${h1}:${h2}::/48`;
  }

  throw new Error(`Invalid IP address: ${rawIp}`);
}
