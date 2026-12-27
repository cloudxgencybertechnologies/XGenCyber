/**
 * Pure CSV escaping and formula neutralization functions (SEC-035, Decision D4).
 */

function isLeadingIgnoredChar(char: string, code: number): boolean {
  if (/\s/.test(char)) return true;
  if ((code >= 0 && code <= 31) || code === 127) return true;
  return (
    code === 0x00ad ||
    code === 0x200b ||
    code === 0x200c ||
    code === 0x200d ||
    code === 0x2060 ||
    code === 0xfeff
  );
}

function getProbeString(input: string): string {
  let idx = 0;
  while (idx < input.length) {
    const code = input.charCodeAt(idx);
    if (!isLeadingIgnoredChar(input[idx]!, code)) {
      break;
    }
    idx++;
  }
  return input.slice(idx);
}

const TRIGGER_CHARS = new Set(['=', '+', '-', '@']);

/**
 * Neutralizes spreadsheet formula injection (SEC-035) and formats a value as an RFC 4180 CSV cell.
 *
 * Algorithm (D4):
 * (1) null/undefined -> ''; Date -> toISOString(); everything else String(value).
 * (2) Let probe = string with leading whitespace, control characters, or zero-width characters removed.
 * (3) If probe starts with one of =, +, -, @, or the string itself starts with TAB (0x09) or CR (0x0D),
 *     prefix the ORIGINAL string with a single quote (').
 * (4) RFC 4180 quoting: if the result contains a double quote, comma, CR, or LF, wrap in double quotes
 *     and escape quotes by doubling them ("").
 */
export function escapeCsvCell(value: unknown): string {
  let str: string;
  if (value === null || value === undefined) {
    str = '';
  } else if (value instanceof Date) {
    str = value.toISOString();
  } else {
    str = String(value);
  }

  // Remove leading whitespace, ASCII control chars, and invisible/zero-width chars for probing
  const probe = getProbeString(str);

  const startsWithTabOrCr = str.startsWith('\t') || str.startsWith('\r');
  const probeStartsTrigger = probe.length > 0 && TRIGGER_CHARS.has(probe[0]!);

  if (probeStartsTrigger || startsWithTabOrCr) {
    str = `'${str}`;
  }

  // RFC 4180 quoting: wrap in quotes and double quotes if cell contains quote, comma, CR, or LF
  if (/[",\r\n]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

/**
 * Formats a single row of cells with CRLF termination.
 */
export function formatCsvRow(cells: unknown[]): string {
  return cells.map((cell) => escapeCsvCell(cell)).join(',') + '\r\n';
}

export const LEAD_EXPORT_COLUMNS = [
  'id',
  'createdAt',
  'name',
  'email',
  'company',
  'phone',
  'interestCategory',
  'serviceTitleSnapshot',
  'status',
  'message',
  'consentAcceptedAt',
  'consentPolicyVersion',
  'sourcePage',
] as const;
