import { describe, it, expect } from 'vitest';
import {
  SiteContactSettingSchema,
  SiteNotificationsSettingSchema,
  HomeHeroSettingSchema,
  HomeTrustItemsSettingSchema,
  HomeEngagementSettingSchema,
  CompanyStorySettingSchema,
  SiteSocialSettingSchema,
} from '@site/shared';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { SiteContactForm } from '../pages/settings/SiteContactForm.js';
import { SiteSocialForm } from '../pages/settings/SiteSocialForm.js';

describe('Settings Schema Limits Verification (ITEM B, D0b)', () => {
  it('site.contact enforces exact limits (phone: 30, address: 200, hours: 100, responseTime: 100)', () => {
    const validBase = {
      email: 'security@example.com',
      phone: 'a'.repeat(30),
      address: 'a'.repeat(200),
      hours: 'a'.repeat(100),
      responseTime: 'a'.repeat(100),
    };
    expect(SiteContactSettingSchema.safeParse(validBase).success).toBe(true);

    expect(SiteContactSettingSchema.safeParse({ ...validBase, phone: 'a'.repeat(31) }).success).toBe(false);
    expect(SiteContactSettingSchema.safeParse({ ...validBase, address: 'a'.repeat(201) }).success).toBe(false);
    expect(SiteContactSettingSchema.safeParse({ ...validBase, hours: 'a'.repeat(101) }).success).toBe(false);
    expect(SiteContactSettingSchema.safeParse({ ...validBase, responseTime: 'a'.repeat(101) }).success).toBe(false);
  });

  it('site.notifications enforces min 1 and max 5 lead recipients', () => {
    expect(SiteNotificationsSettingSchema.safeParse({ leadRecipients: [] }).success).toBe(false);
    expect(SiteNotificationsSettingSchema.safeParse({ leadRecipients: ['a@example.com'] }).success).toBe(true);
    expect(
      SiteNotificationsSettingSchema.safeParse({
        leadRecipients: [
          '1@example.com',
          '2@example.com',
          '3@example.com',
          '4@example.com',
          '5@example.com',
        ],
      }).success,
    ).toBe(true);
    expect(
      SiteNotificationsSettingSchema.safeParse({
        leadRecipients: [
          '1@example.com',
          '2@example.com',
          '3@example.com',
          '4@example.com',
          '5@example.com',
          '6@example.com',
        ],
      }).success,
    ).toBe(false);
  });

  it('home.hero enforces headline, subtext, CTAs and note limits', () => {
    const validBase = {
      label: 'a'.repeat(60),
      headlineParts: {
        regular: 'a'.repeat(80),
        italicAccent: 'a'.repeat(60),
        suffix: 'a'.repeat(80),
      },
      subtext: 'a'.repeat(300),
      primaryCta: { label: 'a'.repeat(40), href: 'https://example.com' },
      secondaryCta: { label: 'a'.repeat(40), href: '/services' },
      note: 'a'.repeat(120),
    };
    expect(HomeHeroSettingSchema.safeParse(validBase).success).toBe(true);

    expect(HomeHeroSettingSchema.safeParse({ ...validBase, label: 'a'.repeat(61) }).success).toBe(false);
    expect(
      HomeHeroSettingSchema.safeParse({
        ...validBase,
        headlineParts: { ...validBase.headlineParts, regular: 'a'.repeat(81) },
      }).success,
    ).toBe(false);
    expect(
      HomeHeroSettingSchema.safeParse({
        ...validBase,
        headlineParts: { ...validBase.headlineParts, italicAccent: 'a'.repeat(61) },
      }).success,
    ).toBe(false);
    expect(
      HomeHeroSettingSchema.safeParse({
        ...validBase,
        headlineParts: { ...validBase.headlineParts, suffix: 'a'.repeat(81) },
      }).success,
    ).toBe(false);
    expect(HomeHeroSettingSchema.safeParse({ ...validBase, subtext: 'a'.repeat(9) }).success).toBe(false);
    expect(HomeHeroSettingSchema.safeParse({ ...validBase, subtext: 'a'.repeat(301) }).success).toBe(false);
    expect(HomeHeroSettingSchema.safeParse({ ...validBase, note: 'a'.repeat(121) }).success).toBe(false);
  });

  it('home.trustItems enforces exactly 4 items, max 60 chars each', () => {
    const valid = ['a'.repeat(60), 'b'.repeat(60), 'c'.repeat(60), 'd'.repeat(60)] as const;
    expect(HomeTrustItemsSettingSchema.safeParse(valid).success).toBe(true);

    expect(HomeTrustItemsSettingSchema.safeParse(['a', 'b', 'c']).success).toBe(false);
    expect(HomeTrustItemsSettingSchema.safeParse(['a', 'b', 'c', 'd', 'e']).success).toBe(false);
    expect(HomeTrustItemsSettingSchema.safeParse(['a'.repeat(61), 'b', 'c', 'd']).success).toBe(false);
  });

  it('home.engagement enforces 1-6 cards and 1-6 bullets per card (max 120 chars)', () => {
    const validCard = {
      name: 'a'.repeat(60),
      description: 'a'.repeat(240),
      bullets: ['b'.repeat(120)],
      ctaLabel: 'c'.repeat(40),
    };
    expect(HomeEngagementSettingSchema.safeParse({ cards: [validCard] }).success).toBe(true);
    expect(HomeEngagementSettingSchema.safeParse({ cards: [] }).success).toBe(false);
    expect(
      HomeEngagementSettingSchema.safeParse({
        cards: Array(7).fill(validCard),
      }).success,
    ).toBe(false);

    expect(
      HomeEngagementSettingSchema.safeParse({
        cards: [{ ...validCard, bullets: [] }],
      }).success,
    ).toBe(false);
    expect(
      HomeEngagementSettingSchema.safeParse({
        cards: [{ ...validCard, bullets: Array(7).fill('bullet') }],
      }).success,
    ).toBe(false);
    expect(
      HomeEngagementSettingSchema.safeParse({
        cards: [{ ...validCard, bullets: ['b'.repeat(121)] }],
      }).success,
    ).toBe(false);
  });

  it('company.story enforces 1-6 paragraphs (10-800 chars) and max 6 facts (label/value: 60 chars)', () => {
    const validParagraph = 'a'.repeat(800);
    const validFact = { label: 'a'.repeat(60), value: 'a'.repeat(60) };

    expect(
      CompanyStorySettingSchema.safeParse({
        paragraphs: [validParagraph],
        facts: [validFact],
      }).success,
    ).toBe(true);

    expect(CompanyStorySettingSchema.safeParse({ paragraphs: [], facts: [] }).success).toBe(false);
    expect(
      CompanyStorySettingSchema.safeParse({
        paragraphs: ['too short'],
        facts: [],
      }).success,
    ).toBe(false);
    expect(
      CompanyStorySettingSchema.safeParse({
        paragraphs: ['a'.repeat(801)],
        facts: [],
      }).success,
    ).toBe(false);
    expect(
      CompanyStorySettingSchema.safeParse({
        paragraphs: Array(7).fill(validParagraph),
        facts: [],
      }).success,
    ).toBe(false);

    expect(
      CompanyStorySettingSchema.safeParse({
        paragraphs: [validParagraph],
        facts: Array(7).fill(validFact),
      }).success,
    ).toBe(false);
    expect(
      CompanyStorySettingSchema.safeParse({
        paragraphs: [validParagraph],
        facts: [{ label: 'a'.repeat(61), value: 'val' }],
      }).success,
    ).toBe(false);
  });

  it('site.social enforces max 200 on linkedin, github, x', () => {
    const valid = {
      linkedin: `https://linkedin.com/company/${'a'.repeat(160)}`,
      github: `https://github.com/${'a'.repeat(170)}`,
      x: `https://x.com/${'a'.repeat(170)}`,
    };
    expect(SiteSocialSettingSchema.safeParse(valid).success).toBe(true);
    expect(SiteSocialSettingSchema.safeParse({ linkedin: `https://linkedin.com/${'a'.repeat(190)}` }).success).toBe(false);
    expect(SiteSocialSettingSchema.safeParse({ github: `https://github.com/${'a'.repeat(190)}` }).success).toBe(false);
    expect(SiteSocialSettingSchema.safeParse({ x: `https://x.com/${'a'.repeat(190)}` }).success).toBe(false);
  });

  it('SiteContactForm inputs include maxLength attributes matching schemas', () => {
    render(
      React.createElement(SiteContactForm, {
        data: { email: 'admin@example.com' },
        onChange: () => {},
        fieldErrors: {},
      }),
    );
    expect((screen.getByLabelText(/phone/i) as HTMLInputElement).maxLength).toBe(30);
    expect((screen.getByLabelText(/office address/i) as HTMLTextAreaElement).maxLength).toBe(200);
    expect((screen.getByLabelText(/business hours/i) as HTMLInputElement).maxLength).toBe(100);
    expect((screen.getByLabelText(/sla response time/i) as HTMLInputElement).maxLength).toBe(100);
  });

  it('SiteSocialForm inputs include maxLength attributes matching schemas', () => {
    render(
      React.createElement(SiteSocialForm, {
        data: {},
        onChange: () => {},
        fieldErrors: {},
      }),
    );
    expect((screen.getByLabelText(/linkedin url/i) as HTMLInputElement).maxLength).toBe(200);
    expect((screen.getByLabelText(/github url/i) as HTMLInputElement).maxLength).toBe(200);
    expect((screen.getByLabelText(/x \(twitter\) url/i) as HTMLInputElement).maxLength).toBe(200);
  });
});
