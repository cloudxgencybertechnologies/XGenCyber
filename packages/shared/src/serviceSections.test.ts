import { describe, it, expect } from 'vitest';
import {
  ServiceBenefitItemSchema,
  ServiceBenefitsSchema,
  ServiceMethodologyStepSchema,
  ServiceMethodologySchema,
  ServiceWhyPartnerReasonSchema,
  ServiceWhyPartnerSchema,
  ServiceDeliverableItemSchema,
  ServicePublishValidationSchema,
} from './schemas/services.js';

describe('M12-8: Service Structured Sections Schemas', () => {
  describe('benefits schema', () => {
    it('accepts valid benefit item within bounds', () => {
      const valid = {
        title: 'Proactive Threat Detection',
        description: 'Continuously monitors external adversary infrastructure and indicators.',
      };
      const parsed = ServiceBenefitItemSchema.safeParse(valid);
      expect(parsed.success).toBe(true);
    });

    it('rejects title shorter than 3 or longer than 60', () => {
      expect(
        ServiceBenefitItemSchema.safeParse({
          title: 'AB',
          description: 'A valid description of threat intelligence benefit.',
        }).success,
      ).toBe(false);

      expect(
        ServiceBenefitItemSchema.safeParse({
          title: 'A'.repeat(61),
          description: 'A valid description of threat intelligence benefit.',
        }).success,
      ).toBe(false);
    });

    it('rejects description shorter than 10 or longer than 200', () => {
      expect(
        ServiceBenefitItemSchema.safeParse({
          title: 'Valid Title',
          description: 'Too short',
        }).success,
      ).toBe(false);

      expect(
        ServiceBenefitItemSchema.safeParse({
          title: 'Valid Title',
          description: 'D'.repeat(201),
        }).success,
      ).toBe(false);
    });

    it('rejects HTML tags in benefit title and description', () => {
      expect(
        ServiceBenefitItemSchema.safeParse({
          title: '<script>alert(1)</script>',
          description: 'A valid description of threat intelligence benefit.',
        }).success,
      ).toBe(false);

      expect(
        ServiceBenefitItemSchema.safeParse({
          title: 'Valid Title',
          description: 'Description with <img src=x onerror=alert(1)> tag.',
        }).success,
      ).toBe(false);
    });

    it('enforces benefits container: max 6 items, intro <= 140 chars', () => {
      const validContainer = {
        intro: 'Comprehensive benefits tailored to mission-critical infrastructure.',
        items: [
          { title: 'Item One', description: 'Description for item number one.' },
          { title: 'Item Two', description: 'Description for item number two.' },
        ],
      };
      expect(ServiceBenefitsSchema.safeParse(validContainer).success).toBe(true);

      // Intro too long (> 140)
      expect(
        ServiceBenefitsSchema.safeParse({
          intro: 'X'.repeat(141),
          items: [],
        }).success,
      ).toBe(false);

      // More than 6 items
      const sevenItems = Array.from({ length: 7 }, (_, i) => ({
        title: `Item Number ${i + 1}`,
        description: `Description for item number ${i + 1} with enough length.`,
      }));
      expect(
        ServiceBenefitsSchema.safeParse({
          items: sevenItems,
        }).success,
      ).toBe(false);
    });
  });

  describe('methodology schema', () => {
    it('accepts valid methodology step (name 2-50, description 10-200)', () => {
      const step = {
        name: 'Reconnaissance',
        description: 'Passive and active enumeration of external network assets.',
      };
      expect(ServiceMethodologyStepSchema.safeParse(step).success).toBe(true);
    });

    it('enforces methodology bounds and rejects HTML', () => {
      expect(
        ServiceMethodologyStepSchema.safeParse({
          name: 'A',
          description: 'Valid description for step.',
        }).success,
      ).toBe(false);

      expect(
        ServiceMethodologyStepSchema.safeParse({
          name: 'Valid Name',
          description: 'Short',
        }).success,
      ).toBe(false);

      expect(
        ServiceMethodologyStepSchema.safeParse({
          name: '<b>Step</b>',
          description: 'Valid description for step.',
        }).success,
      ).toBe(false);
    });

    it('enforces maximum 6 methodology steps', () => {
      const steps = Array.from({ length: 7 }, (_, i) => ({
        name: `Step ${i + 1}`,
        description: `Description for methodology step ${i + 1} with enough text.`,
      }));
      expect(ServiceMethodologySchema.safeParse(steps).success).toBe(false);
    });
  });

  describe('whyPartner schema', () => {
    it('accepts valid whyPartner container (intro 0-300, reasons 0-6 {title 3-60, supportingLine 0-140})', () => {
      const valid = {
        intro: 'We combine human expertise with automated platforms.',
        reasons: [
          {
            title: 'Certified Operators',
            supportingLine: 'Our engineers hold active OSCP and CREST credentials.',
          },
        ],
      };
      expect(ServiceWhyPartnerSchema.safeParse(valid).success).toBe(true);
    });

    it('rejects intro longer than 300 or reason title longer than 60', () => {
      expect(
        ServiceWhyPartnerSchema.safeParse({
          intro: 'A'.repeat(301),
          reasons: [],
        }).success,
      ).toBe(false);

      expect(
        ServiceWhyPartnerReasonSchema.safeParse({
          title: 'A'.repeat(61),
          supportingLine: 'Valid line.',
        }).success,
      ).toBe(false);
    });

    it('rejects HTML in reasons', () => {
      expect(
        ServiceWhyPartnerReasonSchema.safeParse({
          title: '<a href="#">Click</a>',
          supportingLine: 'Valid supporting line.',
        }).success,
      ).toBe(false);
    });
  });

  describe('deliverables schema', () => {
    it('accepts structured deliverables (title 3-60, description 0-160)', () => {
      const item = {
        title: 'Executive Summary Report',
        description: 'High-level risk narrative for executive leadership and board.',
      };
      expect(ServiceDeliverableItemSchema.safeParse(item).success).toBe(true);
    });

    it('rejects title shorter than 3 or longer than 60, and rejects HTML', () => {
      expect(ServiceDeliverableItemSchema.safeParse({ title: 'AB' }).success).toBe(false);
      expect(ServiceDeliverableItemSchema.safeParse({ title: 'X'.repeat(61) }).success).toBe(false);
      expect(
        ServiceDeliverableItemSchema.safeParse({
          title: '<script>alert(1)</script>',
        }).success,
      ).toBe(false);
    });
  });

  describe('publish readiness validation', () => {
    const basePublishData = {
      summary: 'Thorough penetration testing for modern enterprise cloud environments.',
      overview: ['Overview paragraph describing the depth of cloud architecture reviews.'],
      group: '507f1f77bcf86cd799439011',
      iconKey: 'cloud',
    };

    it('allows publishing when structured sections are omitted or empty', () => {
      expect(ServicePublishValidationSchema.safeParse(basePublishData).success).toBe(true);
      expect(
        ServicePublishValidationSchema.safeParse({
          ...basePublishData,
          benefits: { items: [] },
          methodology: [],
          whyPartner: { reasons: [] },
          deliverables: [],
        }).success,
      ).toBe(true);
    });

    it('rejects publishing when benefits contain bracket placeholders', () => {
      const res1 = ServicePublishValidationSchema.safeParse({
        ...basePublishData,
        benefits: {
          intro: '[INTRO PLACEHOLDER]',
          items: [{ title: 'Valid Title', description: 'Valid benefit description here.' }],
        },
      });
      expect(res1.success).toBe(false);

      const res2 = ServicePublishValidationSchema.safeParse({
        ...basePublishData,
        benefits: {
          items: [{ title: '[BENEFIT TITLE]', description: 'Valid benefit description here.' }],
        },
      });
      expect(res2.success).toBe(false);
    });

    it('rejects publishing when methodology contains bracket placeholders', () => {
      const res = ServicePublishValidationSchema.safeParse({
        ...basePublishData,
        methodology: [{ name: '[STEP 1]', description: 'Valid methodology step description.' }],
      });
      expect(res.success).toBe(false);
    });

    it('rejects publishing when whyPartner contains bracket placeholders', () => {
      const res = ServicePublishValidationSchema.safeParse({
        ...basePublishData,
        whyPartner: {
          intro: 'Valid intro.',
          reasons: [{ title: '[REASON 1]', supportingLine: 'Valid line.' }],
        },
      });
      expect(res.success).toBe(false);
    });

    it('rejects publishing when deliverables contain bracket placeholders', () => {
      const res = ServicePublishValidationSchema.safeParse({
        ...basePublishData,
        deliverables: [{ title: '[DELIVERABLE 1]', description: 'Valid description.' }],
      });
      expect(res.success).toBe(false);
    });
  });
});
