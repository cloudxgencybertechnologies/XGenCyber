import { describe, it, expect } from 'vitest';
import {
  ErrorCodes,
  parseIfMatch,
  AdminServicesQuerySchema,
  IdParamSchema,
  CreateServiceSchema,
  UpdateServiceSchema,
  ReorderServicesRequestSchema,
} from './index.js';

describe('M6a Shared Schemas and Helpers (ITEM B)', () => {
  it('includes PRECONDITION_REQUIRED in ErrorCodes', () => {
    expect(ErrorCodes.PRECONDITION_REQUIRED).toBe('PRECONDITION_REQUIRED');
    expect(ErrorCodes).toContain('PRECONDITION_REQUIRED');
  });

  it('parses If-Match header with parseIfMatch', () => {
    expect(parseIfMatch('"0"')).toBe(0);
    expect(parseIfMatch('"42"')).toBe(42);
    expect(parseIfMatch('42')).toBe(42);
    expect(parseIfMatch('"invalid"')).toBeNull();
    expect(parseIfMatch('"-1"')).toBeNull();
    expect(parseIfMatch(undefined)).toBeNull();
    expect(parseIfMatch('')).toBeNull();
  });

  it('validates AdminServicesQuerySchema with strictness', () => {
    const valid = AdminServicesQuerySchema.safeParse({
      status: 'draft',
      category: 'security',
      q: 'cloud pentest',
      page: 1,
      limit: 20,
    });
    expect(valid.success).toBe(true);

    const withExtra = AdminServicesQuerySchema.safeParse({
      extraField: 'not-allowed',
    });
    expect(withExtra.success).toBe(false);
  });

  it('validates IdParamSchema for 24-hex Mongo ObjectIds', () => {
    expect(IdParamSchema.safeParse({ id: '507f1f77bcf86cd799439011' }).success).toBe(true);
    expect(IdParamSchema.safeParse({ id: 'invalid-id' }).success).toBe(false);
  });

  it('CreateServiceSchema rejects status in body (D3)', () => {
    const payload = {
      title: 'Valid Service Title',
      slug: 'valid-service-title',
      category: 'security',
      group: '507f1f77bcf86cd799439011',
      summary: 'A valid summary for this service exceeding 20 chars.',
      overview: ['Valid overview paragraph.'],
      iconKey: 'cloud',
      status: 'draft',
    };
    const res = CreateServiceSchema.safeParse(payload);
    expect(res.success).toBe(false);
  });

  it('UpdateServiceSchema rejects status and category in body (D3)', () => {
    expect(UpdateServiceSchema.safeParse({ category: 'security' }).success).toBe(false);
    expect(UpdateServiceSchema.safeParse({ status: 'published' }).success).toBe(false);
  });

  it('ReorderServicesRequestSchema rejects duplicate ids and arrays over 200 items', () => {
    const duplicates = [
      { id: '507f1f77bcf86cd799439011', order: 1 },
      { id: '507f1f77bcf86cd799439011', order: 2 },
    ];
    expect(ReorderServicesRequestSchema.safeParse(duplicates).success).toBe(false);

    const over200 = Array.from({ length: 201 }, (_, i) => ({
      id: `507f1f77bcf86cd7994390${String(i).padStart(3, '0')}`,
      order: i,
    }));
    expect(ReorderServicesRequestSchema.safeParse(over200).success).toBe(false);
  });
});
