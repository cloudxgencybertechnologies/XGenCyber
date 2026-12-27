import { describe, it, expect } from 'vitest';
import {
  GalleryCategories,
  GalleryStatuses,
  CreateGalleryItemSchema,
  UpdateGalleryItemSchema,
  PublicGalleryItemSchema,
  GalleryQuerySchema,
  validateGalleryPublishReadiness,
} from './index.js';

describe('Gallery Shared Schemas and Validation', () => {
  it('validates categories and statuses constants', () => {
    expect(GalleryCategories).toContain('company-events');
    expect(GalleryCategories).toContain('team');
    expect(GalleryCategories).toContain('office');
    expect(GalleryCategories).toContain('training-workshops');
    expect(GalleryCategories).toContain('other');
    expect(GalleryStatuses).toEqual(['draft', 'published']);
  });

  it('validates CreateGalleryItemSchema constraints', () => {
    const valid = {
      title: 'Annual Team Retreat',
      caption: 'Team building in the mountains',
      altText: 'Antigravity engineering team posing on a summit',
      category: 'team',
      itemDate: '2026-06-15',
      showsPeople: true,
      peoplePermissionConfirmed: true,
      peoplePermissionNote: 'Signed consent forms in HR archive',
    };
    expect(() => CreateGalleryItemSchema.parse(valid)).not.toThrow();

    // Title too short (<3)
    expect(() => CreateGalleryItemSchema.parse({ ...valid, title: 'Hi' })).toThrow();
    // Title with bracket placeholder
    expect(() => CreateGalleryItemSchema.parse({ ...valid, title: 'Team [Event] 2026' })).toThrow();
    // Invalid category
    expect(() => CreateGalleryItemSchema.parse({ ...valid, category: 'unknown' })).toThrow();

    // UpdateGalleryItemSchema allows partial fields
    const partialUpdate = UpdateGalleryItemSchema.parse({ title: 'Updated Team Retreat' });
    expect(partialUpdate.title).toBe('Updated Team Retreat');
  });

  it('enforces publish readiness rules', () => {
    const itemWithoutImage = {
      title: 'Cybersecurity Workshop',
      altText: 'Audience watching cybersecurity presentation on stage',
      category: 'training-workshops' as const,
      showsPeople: false,
      peoplePermissionConfirmed: false,
    };

    const resNoImage = validateGalleryPublishReadiness(itemWithoutImage);
    expect(resNoImage.ready).toBe(false);
    expect(resNoImage.errors.some((e) => /image/i.test(e))).toBe(true);

    const readyItem = {
      ...itemWithoutImage,
      image: {
        storedName: 'photo-123.jpg',
        ext: '.jpg' as const,
        mime: 'image/jpeg',
        sizeBytes: 102400,
        sha256: 'a'.repeat(64),
        width: 1200,
        height: 800,
        alt: 'Audience watching cybersecurity presentation on stage',
      },
    };

    const resReady = validateGalleryPublishReadiness(readyItem);
    expect(resReady.ready).toBe(true);
    expect(resReady.errors).toEqual([]);

    // When showsPeople is true, peoplePermissionConfirmed MUST be true
    const peopleWithoutPerm = {
      ...readyItem,
      showsPeople: true,
      peoplePermissionConfirmed: false,
    };
    const resNoPerm = validateGalleryPublishReadiness(peopleWithoutPerm);
    expect(resNoPerm.ready).toBe(false);
    expect(resNoPerm.errors.some((e) => /permission/i.test(e))).toBe(true);

    // Alt text < 10 chars is rejected for publish
    const shortAlt = {
      ...readyItem,
      altText: 'Too short',
    };
    const resShortAlt = validateGalleryPublishReadiness(shortAlt);
    expect(resShortAlt.ready).toBe(false);
    expect(resShortAlt.errors.some((e) => /alt/i.test(e))).toBe(true);
  });

  it('never allows peoplePermissionNote in PublicGalleryItemSchema', () => {
    const validPublic = {
      id: '507f1f77bcf86cd799439011',
      title: 'Office Open Day',
      caption: 'Touring the security operations center',
      altText: 'Operations center floor with monitoring screens',
      category: 'office' as const,
      itemDate: '2026-05-10',
      sortOrder: 1,
      imageUrl: '/api/v1/public/gallery/507f1f77bcf86cd799439011/image',
      width: 1600,
      height: 1200,
      aspectRatio: 1.3333333333333333,
    };
    expect(() => PublicGalleryItemSchema.parse(validPublic)).not.toThrow();

    // strict schema rejects peoplePermissionNote
    expect(() =>
      PublicGalleryItemSchema.parse({
        ...validPublic,
        peoplePermissionNote: 'Confidential HR note',
      }),
    ).toThrow();
  });

  it('validates query params returning 400-safe parsed objects', () => {
    const query = GalleryQuerySchema.parse({ page: '2', category: 'team' });
    expect(query.page).toBe(2);
    expect(query.category).toBe('team');

    expect(() => GalleryQuerySchema.parse({ page: '0' })).toThrow();
    expect(() => GalleryQuerySchema.parse({ category: 'invalid' })).toThrow();
  });
});

