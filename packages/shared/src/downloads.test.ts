import { describe, it, expect } from 'vitest';
import {
  DownloadSchema,
  CreateDownloadSchema,
  UpdateDownloadSchema,
  DownloadFileSchema,
  PublicDownloadItemSchema,
  DownloadCategories,
  AllowedDownloadExtensions,
} from './index.js';

describe('Shared Download Schemas (M12-3.3)', () => {
  const validObjectId = '507f1f77bcf86cd799439011';
  const validSha256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

  const validFile = {
    storedName: '123e4567-e89b-12d3-a456-426614174000.pdf',
    originalName: 'incident-response.pdf',
    ext: '.pdf' as const,
    mime: 'application/pdf',
    sizeBytes: 1024,
    sha256: validSha256,
  };

  const validDownload = {
    id: validObjectId,
    slug: 'incident-response-template',
    title: 'Incident Response Template',
    description: 'Fill-in template for recording and reviewing a security incident.',
    category: 'template' as const,
    status: 'published' as const,
    file: validFile,
  };

  it('validates a complete, valid Download document', () => {
    const parsed = DownloadSchema.parse(validDownload);
    expect(parsed.slug).toBe('incident-response-template');
    expect(parsed.file?.sizeBytes).toBe(1024);
  });

  it('validates a draft Download without file', () => {
    const draft = {
      ...validDownload,
      status: 'draft' as const,
      file: undefined,
    };
    const parsed = DownloadSchema.parse(draft);
    expect(parsed.status).toBe('draft');
    expect(parsed.file).toBeUndefined();
  });

  describe('Title & Description Validation', () => {
    it('rejects titles over 120 characters', () => {
      expect(() =>
        CreateDownloadSchema.parse({
          title: 'A'.repeat(121),
          description: 'Valid description',
          category: 'guide',
        }),
      ).toThrow();
    });

    it('rejects bracket placeholders in title', () => {
      expect(() =>
        CreateDownloadSchema.parse({
          title: 'Guide for [COMPANY_NAME]',
          description: 'Valid description',
          category: 'guide',
        }),
      ).toThrow(/bracket/i);
    });

    it('rejects descriptions over 300 characters', () => {
      expect(() =>
        CreateDownloadSchema.parse({
          title: 'Valid Title',
          description: 'A'.repeat(301),
          category: 'guide',
        }),
      ).toThrow();
    });

    it('rejects bracket placeholders in description', () => {
      expect(() =>
        CreateDownloadSchema.parse({
          title: 'Valid Title',
          description: 'Contact [EMAIL] for more information.',
          category: 'guide',
        }),
      ).toThrow(/bracket/i);
    });

    it('UpdateDownloadSchema parses partial updates and rejects extra fields', () => {
      const parsed = UpdateDownloadSchema.parse({
        title: 'Updated Title',
      });
      expect(parsed.title).toBe('Updated Title');
      expect(() =>
        UpdateDownloadSchema.parse({
          extraField: 'not allowed',
        }),
      ).toThrow();
    });
  });

  describe('Categories and Extensions Allowlist', () => {
    it('accepts all allowed categories', () => {
      for (const cat of DownloadCategories) {
        const parsed = CreateDownloadSchema.parse({
          title: 'Valid Title',
          description: 'Valid description',
          category: cat,
        });
        expect(parsed.category).toBe(cat);
      }
    });

    it('rejects unknown category', () => {
      expect(() =>
        CreateDownloadSchema.parse({
          title: 'Valid Title',
          description: 'Valid description',
          // @ts-expect-error testing invalid category
          category: 'invalid-category',
        }),
      ).toThrow();
    });

    it('accepts all allowlisted file extensions', () => {
      for (const ext of AllowedDownloadExtensions) {
        const file = DownloadFileSchema.parse({
          ...validFile,
          ext,
        });
        expect(file.ext).toBe(ext);
      }
    });

    it('rejects disallowed file extensions (.exe, .sh, .svg, .html)', () => {
      const disallowed = ['.exe', '.sh', '.svg', '.html', '.msi', '.bat', '.js'];
      for (const ext of disallowed) {
        expect(() =>
          DownloadFileSchema.parse({
            ...validFile,
            ext,
          }),
        ).toThrow();
      }
    });
  });

  describe('File Size and Hash Validation', () => {
    it('rejects file size > 10 MB', () => {
      expect(() =>
        DownloadFileSchema.parse({
          ...validFile,
          sizeBytes: 10 * 1024 * 1024 + 1,
        }),
      ).toThrow();
    });

    it('rejects 0-byte (empty) file', () => {
      expect(() =>
        DownloadFileSchema.parse({
          ...validFile,
          sizeBytes: 0,
        }),
      ).toThrow();
    });

    it('rejects invalid sha256 hash format', () => {
      expect(() =>
        DownloadFileSchema.parse({
          ...validFile,
          sha256: 'not-a-valid-sha256',
        }),
      ).toThrow(/sha-256/i);
    });
  });

  describe('PublicDownloadItemSchema', () => {
    it('validates public card item without internal file fields', () => {
      const publicItem = {
        id: validObjectId,
        slug: 'incident-response-template',
        title: 'Incident Response Template',
        description: 'Fill-in template for recording and reviewing a security incident.',
        category: 'template' as const,
        fileType: 'DOCX',
        sizeBytes: 38092,
        formattedSize: '37.2 KB',
      };
      const parsed = PublicDownloadItemSchema.parse(publicItem);
      expect(parsed.slug).toBe('incident-response-template');
      expect(parsed.fileType).toBe('DOCX');
      // @ts-expect-error storedName should not exist on public item
      expect(parsed.storedName).toBeUndefined();
    });
  });
});
