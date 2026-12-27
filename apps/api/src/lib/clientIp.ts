import type { Request } from 'express';

export function getClientIp(req: Request): string {
  const ip = req.ip;
  if (typeof ip !== 'string' || ip.length === 0) {
    throw new Error('Client IP unavailable');
  }
  return ip;
}
