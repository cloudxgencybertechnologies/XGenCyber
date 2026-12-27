import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Request } from 'express';
// Will import getClientIp once created; for now import dynamically or test directly
import { getClientIp } from '../lib/clientIp.js';

describe('ITEM E - No IP fallback', () => {
  it('getClientIp returns req.ip when valid string and throws Error when missing or empty', () => {
    const validReq = { ip: '192.168.1.1' } as Request;
    expect(getClientIp(validReq)).toBe('192.168.1.1');

    const undefinedReq = {} as Request;
    expect(() => getClientIp(undefinedReq)).toThrow('Client IP unavailable');

    const emptyReq = { ip: '' } as Request;
    expect(() => getClientIp(emptyReq)).toThrow('Client IP unavailable');

    const nonStringReq = { ip: 123 as unknown as string } as Request;
    expect(() => getClientIp(nonStringReq)).toThrow('Client IP unavailable');
  });

  it('scans apps/api/src (excluding tests) and asserts no fallback IP or "req.ip as string" or default ip param', () => {
    const srcDir = path.resolve(__dirname, '..');
    const violations: { file: string; line: number; text: string }[] = [];

    function scanDir(dir: string) {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'tests') continue; // exclude tests
          scanDir(fullPath);
        } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.js'))) {
          const content = fs.readFileSync(fullPath, 'utf8');
          const lines = content.split('\n');
          lines.forEach((line, idx) => {
            // Check for forbidden patterns
            if (
              line.includes("|| '127.0.0.1'") ||
              line.includes('|| "127.0.0.1"') ||
              line.includes("?? '127.0.0.1'") ||
              line.includes('?? "127.0.0.1"') ||
              line.includes('req.ip as string') ||
              /ip\s*:\s*string\s*=\s*['"]127\.0\.0\.1['"]/.test(line)
            ) {
              violations.push({
                file: path.relative(srcDir, fullPath),
                line: idx + 1,
                text: line.trim(),
              });
            }
          });
        }
      }
    }

    scanDir(srcDir);
    expect(violations).toEqual([]);
  });
});
