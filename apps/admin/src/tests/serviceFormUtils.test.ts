import { describe, it, expect } from 'vitest';
import {
  createDefaultFormData,
  serviceDetailToFormData,
  formDataToCreatePayload,
  formDataToUpdatePayload,
  generateSlugFromTitle,
  validateServiceFormData,
} from '../pages/serviceFormUtils.js';
import type { AdminServiceDetail } from '../api/client.js';

describe('Service Form State, Converters and Validation (D3, D5, D6)', () => {
  it('generateSlugFromTitle creates kebab-case slugs from titles', () => {
    expect(generateSlugFromTitle('Penetration Testing & Security Audit')).toBe('penetration-testing-security-audit');
    expect(generateSlugFromTitle('  AI Operations 2.0  ')).toBe('ai-operations-2-0');
    expect(generateSlugFromTitle('---Hello---World---')).toBe('hello-world');
  });

  it('createDefaultFormData initializes valid default structure with at least one overview paragraph', () => {
    const data = createDefaultFormData('security');
    expect(data.category).toBe('security');
    expect(data.iconKey).toBe('globe');
    expect(data.overview).toHaveLength(1);
    expect(data.overview[0]?.text).toBe('');
    expect(data.audience).toHaveLength(0);
    expect(data.deliverables).toHaveLength(0);
    expect(data.processSteps).toHaveLength(0);
    expect(data.standards).toHaveLength(0);
    expect(data.faqs).toHaveLength(0);
    expect(data.relatedServices).toEqual([]);
    expect(data.order).toBe(0);
    expect(data.seoTitle).toBe('');
    expect(data.seoDescription).toBe('');
  });

  it('serviceDetailToFormData correctly maps server detail into form state with client ids', () => {
    const detail: AdminServiceDetail = {
      id: '64f1a2b3c4d5e6f7a8b9c0d1',
      title: 'Cloud Penetration Testing',
      slug: 'cloud-penetration-testing',
      category: 'security',
      group: '64f1a2b3c4d5e6f7a8b9c0d2',
      summary: 'Comprehensive cloud architecture security review and penetration tests.',
      overview: ['Overview paragraph 1', 'Overview paragraph 2'],
      audience: [{ title: 'DevSecOps', text: 'Cloud engineers' }],
      deliverables: ['Audit report', 'Remediation guide'],
      processSteps: [{ title: 'Reconnaissance', text: 'Enumerate assets' }],
      standards: ['SOC 2', 'ISO 27001'],
      faqs: [{ question: 'Is testing non-destructive?', answer: 'Yes, absolutely.' }],
      iconKey: 'cloud',
      relatedServices: ['64f1a2b3c4d5e6f7a8b9c0d3'],
      order: 1,
      seo: { title: 'Cloud Pen Testing', description: 'Expert cloud pentesting' },
      status: 'draft',
      revision: 2,
    };

    const form = serviceDetailToFormData(detail);
    expect(form.title).toBe(detail.title);
    expect(form.slug).toBe(detail.slug);
    expect(form.category).toBe(detail.category);
    expect(form.group).toBe(detail.group);
    expect(form.iconKey).toBe(detail.iconKey);
    expect(form.summary).toBe(detail.summary);
    expect(form.overview).toHaveLength(2);
    expect(form.overview[0]?.text).toBe('Overview paragraph 1');
    expect(form.overview[0]?._clientId).toBeDefined();
    expect(form.audience[0]?.title).toBe('DevSecOps');
    expect(form.deliverables[0]?.text).toBe('Audit report');
    expect(form.processSteps[0]?.title).toBe('Reconnaissance');
    expect(form.standards[0]?.text).toBe('SOC 2');
    expect(form.faqs[0]?.question).toBe('Is testing non-destructive?');
    expect(form.relatedServices).toEqual(['64f1a2b3c4d5e6f7a8b9c0d3']);
    expect(form.seoTitle).toBe('Cloud Pen Testing');
    expect(form.seoDescription).toBe('Expert cloud pentesting');
  });

  it('formDataToCreatePayload converts form data to CreateService payload and omits empty seo', () => {
    const data = createDefaultFormData('security');
    data.title = 'Web Security';
    data.slug = 'web-security';
    data.group = '64f1a2b3c4d5e6f7a8b9c0d2';
    data.summary = 'A thorough evaluation of web application security weaknesses.';
    data.overview = [{ _clientId: 'o1', text: 'Comprehensive assessment of web endpoints.' }];
    data.deliverables = [{ _clientId: 'd1', text: 'Detailed vulnerabilities report' }];

    const payload = formDataToCreatePayload(data);
    expect(payload.title).toBe('Web Security');
    expect(payload.slug).toBe('web-security');
    expect(payload.category).toBe('security');
    expect(payload.group).toBe('64f1a2b3c4d5e6f7a8b9c0d2');
    expect(payload.overview).toEqual(['Comprehensive assessment of web endpoints.']);
    expect(payload.deliverables).toEqual(['Detailed vulnerabilities report']);
    expect(payload.seo).toBeUndefined();
  });

  it('formDataToUpdatePayload produces UpdateService payload omitting category', () => {
    const data = createDefaultFormData('security');
    data.title = 'Updated Title';
    data.summary = 'A thorough evaluation of web application security weaknesses.';
    data.overview = [{ _clientId: 'o1', text: 'Updated overview text.' }];

    const payload = formDataToUpdatePayload(data);
    expect(payload.title).toBe('Updated Title');
    expect('category' in payload).toBe(false);
  });

  it('validateServiceFormData returns field errors and error summary on invalid inputs', () => {
    const data = createDefaultFormData('security');
    data.title = 'AB'; // too short
    data.slug = 'Invalid Slug!'; // invalid format
    data.summary = 'Short'; // too short (<20)
    data.group = ''; // required
    data.overview = [{ _clientId: 'o1', text: '' }]; // empty paragraph

    const result = validateServiceFormData(data, 'create');
    expect(result.isValid).toBe(false);
    expect(result.fieldErrors['title']).toBeDefined();
    expect(result.fieldErrors['slug']).toBeDefined();
    expect(result.fieldErrors['summary']).toBeDefined();
    expect(result.fieldErrors['group']).toBeDefined();
    expect(result.fieldErrors['overview.0']).toBeDefined();

    expect(result.errorSummary.length).toBeGreaterThanOrEqual(4);
    expect(result.errorSummary[0]?.targetId).toBe('field-title');
  });

  it('validateServiceFormData succeeds on valid form data', () => {
    const data = createDefaultFormData('security');
    data.title = 'Cloud Security Assessment';
    data.slug = 'cloud-security-assessment';
    data.group = '64f1a2b3c4d5e6f7a8b9c0d2';
    data.summary = 'Comprehensive assessment of cloud infrastructure and IAM policies.';
    data.overview = [{ _clientId: 'o1', text: 'Detailed overview paragraph for testing.' }];

    const result = validateServiceFormData(data, 'create');
    expect(result.isValid).toBe(true);
    expect(Object.keys(result.fieldErrors)).toHaveLength(0);
    expect(result.errorSummary).toHaveLength(0);
  });
});
