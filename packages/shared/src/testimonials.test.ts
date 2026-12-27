import { describe, it, expect } from 'vitest';
import {
  CreateTestimonialSchema,
  UpdateTestimonialSchema,
  PublicTestimonialsQuerySchema,
  PublicTestimonialSchema,
  isPlaceholderQuote,
  validateTestimonialPublishReadiness,
} from './schemas/testimonials.js';
import { hasBracketPlaceholder } from './schemas/blog.js';

describe('Testimonial Shared Schemas & Validators', () => {
  const validBase = {
    quote: 'Antigravity performed an exceptional penetration test and secured our core cloud infra.',
    authorName: 'Jane Doe',
    authorRole: 'Chief Information Security Officer',
    organization: 'Acme Corp',
    anonymous: false,
    permissionConfirmed: true,
    permissionNote: 'Written email consent received on 2026-10-20 from jane@acme.com',
    featured: false,
    sortOrder: 0,
    status: 'draft' as const,
  };

  it('validates a standard draft testimonial', () => {
    const parsed = CreateTestimonialSchema.safeParse(validBase);
    expect(parsed.success).toBe(true);
  });

  it('validates an anonymous testimonial without authorName', () => {
    const parsed = CreateTestimonialSchema.safeParse({
      ...validBase,
      authorName: undefined,
      anonymous: true,
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects missing authorName when anonymous is false', () => {
    const parsed = CreateTestimonialSchema.safeParse({
      ...validBase,
      authorName: '',
      anonymous: false,
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.path).toContain('authorName');
    }
  });

  it('rejects short quote (< 20 chars) and long quote (> 500 chars)', () => {
    const short = CreateTestimonialSchema.safeParse({
      ...validBase,
      quote: 'Too short',
    });
    expect(short.success).toBe(false);

    const long = CreateTestimonialSchema.safeParse({
      ...validBase,
      quote: 'A'.repeat(501),
    });
    expect(long.success).toBe(false);
  });

  it('rejects placeholder quotes (lorem ipsum, your quote here, brackets)', () => {
    expect(isPlaceholderQuote('Lorem ipsum dolor sit amet, consectetur adipiscing elit.')).toBe(true);
    expect(isPlaceholderQuote('Insert your quote here for display on the public website.')).toBe(true);
    expect(isPlaceholderQuote('[CUSTOMER TESTIMONIAL ABOUT PENETRATION TESTING]')).toBe(true);
    expect(isPlaceholderQuote('This is a real authentic quote praising our technical security work.')).toBe(false);

    const parsedLorem = CreateTestimonialSchema.safeParse({
      ...validBase,
      quote: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit sed do eiusmod.',
    });
    expect(parsedLorem.success).toBe(false);
  });

  it('rejects bracket placeholders in authorName, authorRole, and organization', () => {
    expect(hasBracketPlaceholder('[OWNER NAME]')).toBe(true);
    expect(hasBracketPlaceholder('Jane Doe')).toBe(false);

    const badName = CreateTestimonialSchema.safeParse({
      ...validBase,
      authorName: '[CLIENT NAME]',
    });
    expect(badName.success).toBe(false);

    const badRole = CreateTestimonialSchema.safeParse({
      ...validBase,
      authorRole: '[ROLE TITLE]',
    });
    expect(badRole.success).toBe(false);

    const badOrg = CreateTestimonialSchema.safeParse({
      ...validBase,
      organization: '[CLIENT COMPANY]',
    });
    expect(badOrg.success).toBe(false);
  });

  it('enforces permissionNote when permissionConfirmed is true', () => {
    const missingNote = CreateTestimonialSchema.safeParse({
      ...validBase,
      permissionConfirmed: true,
      permissionNote: '',
    });
    expect(missingNote.success).toBe(false);
  });

  it('enforces strict publish readiness before publishing', () => {
    // Cannot publish without permission confirmed
    const unconfirmed = CreateTestimonialSchema.safeParse({
      ...validBase,
      status: 'published',
      permissionConfirmed: false,
      permissionNote: undefined,
    });
    expect(unconfirmed.success).toBe(false);

    // Cannot publish placeholder quote
    const placeholderPublish = validateTestimonialPublishReadiness({
      ...validBase,
      quote: 'Sample quote here for testing purposes only.',
    });
    expect(placeholderPublish.ready).toBe(false);
    expect(placeholderPublish.errors.some((e) => e.includes('placeholder'))).toBe(true);

    // Cannot publish non-anonymous without authorName
    const namelessPublish = validateTestimonialPublishReadiness({
      ...validBase,
      authorName: '',
      anonymous: false,
    });
    expect(namelessPublish.ready).toBe(false);

    // Happy publish path
    const ready = validateTestimonialPublishReadiness(validBase);
    expect(ready.ready).toBe(true);
    expect(ready.errors).toHaveLength(0);
  });

  it('validates public query service parameter', () => {
    const validQuery = PublicTestimonialsQuerySchema.safeParse({ service: 'cloud-penetration-testing' });
    expect(validQuery.success).toBe(true);

    const invalidUpper = PublicTestimonialsQuerySchema.safeParse({ service: 'Cloud-Security' });
    expect(invalidUpper.success).toBe(false);

    const invalidLong = PublicTestimonialsQuerySchema.safeParse({ service: 'a'.repeat(81) });
    expect(invalidLong.success).toBe(false);
  });

  it('verifies PublicTestimonialSchema contains only public fields and rejects private ones', () => {
    const publicData = {
      quote: 'Great security assessment team.',
      displayName: 'Jane Doe',
      authorRole: 'Head of InfoSec',
      organization: 'Acme Inc',
      relatedServiceSlug: 'cloud-penetration-testing',
      featured: true,
    };
    expect(PublicTestimonialSchema.safeParse(publicData).success).toBe(true);

    // Extra forbidden internal fields are stripped/rejected by strict schema
    const leakyData = {
      ...publicData,
      permissionNote: 'Internal secret consent note',
      permissionConfirmed: true,
      authorName: 'Real Name Leaked',
    };
    expect(PublicTestimonialSchema.safeParse(leakyData).success).toBe(false);
  });

  it('validates partial updates with UpdateTestimonialSchema', () => {
    const partial = { quote: 'Updated quote exceeding the minimum length required.' };
    const res = UpdateTestimonialSchema.safeParse(partial);
    expect(res.success).toBe(true);
  });
});
