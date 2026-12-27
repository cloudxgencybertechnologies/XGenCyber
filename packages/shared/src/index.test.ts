import { describe, it, expect } from 'vitest';
import {
  IconKeys,
  Roles,
  Categories,
  ServiceStatuses,
  LeadStatuses,
  InterestCategories,
  ErrorCodes,
  SettingKeys,
  SettingSchemaMap,
  getSettingSchema,
  createPlainTextSchema,
  EmailSchema,
  LoginPasswordSchema,
  NewPasswordSchema,
  MfaCodeSchema,
  normalizeRecoveryCode,
  InviteTokenSchema,
  PaginationQuerySchema,
  SafeUserSchema,
  LoginRequestSchema,
  MfaVerifyRequestSchema,
  ChangePasswordRequestSchema,
  AcceptInviteRequestSchema,
  InviteUserRequestSchema,
  UpdateUserStatusRequestSchema,
  PublicLeadSubmissionSchema,
  AddLeadNoteRequestSchema,
  UpdateLeadStatusRequestSchema,
  ServiceGroupSchema,
  CreateServiceGroupSchema,
  UpdateServiceGroupSchema,
  CreateServiceSchema,
  UpdateServiceSchema,
  ReorderServicesRequestSchema,
  PublicServiceCardSchema,
  PublicServiceDetailSchema,
  CreateTeamMemberSchema,
  UpdateTeamMemberSchema,
  PublicTeamMemberSchema,
  CreateFaqSchema,
  UpdateFaqSchema,
  PublicFaqSchema,
  QueryAuditLogsSchema,
} from './index.js';

describe('Milestone M1 — Constants & Enums', () => {
  it('defines fixed roles and categories', () => {
    expect(Roles).toEqual(['admin', 'editor']);
    expect(Categories).toEqual(['security', 'ai']);
    expect(ServiceStatuses).toEqual(['draft', 'published']);
    expect(LeadStatuses).toEqual(['new', 'contacted', 'qualified', 'closed', 'spam']);
    expect(InterestCategories).toEqual(['security', 'ai', 'both', 'unsure']);
  });

  it('contains exactly the 20 verified design system iconKeys', () => {
    expect(IconKeys).toHaveLength(20);
    expect(IconKeys).toContain('globe');
    expect(IconKeys).toContain('smartphone');
    expect(IconKeys).toContain('cloud');
    expect(IconKeys).toContain('network');
    expect(IconKeys).toContain('siren');
    expect(IconKeys).toContain('scan-search');
    expect(IconKeys).toContain('graduation-cap');
    expect(IconKeys).toContain('users');
    expect(IconKeys).toContain('presentation');
    expect(IconKeys).toContain('swords');
    expect(IconKeys).toContain('wrench');
    expect(IconKeys).toContain('workflow');
    expect(IconKeys).toContain('bot');
    expect(IconKeys).toContain('sparkles');
    expect(IconKeys).toContain('mic');
    expect(IconKeys).toContain('layout-template');
    expect(IconKeys).toContain('code');
    expect(IconKeys).toContain('megaphone');
    expect(IconKeys).toContain('shield-check');
    expect(IconKeys).toContain('file-text');
  });

  it('defines API error codes matching API_SPEC', () => {
    expect(ErrorCodes).toContain('VALIDATION_ERROR');
    expect(ErrorCodes).toContain('CAPTCHA_FAILED');
    expect(ErrorCodes).toContain('UNAUTHENTICATED');
    expect(ErrorCodes).toContain('INVALID_CREDENTIALS');
    expect(ErrorCodes).toContain('FORBIDDEN');
    expect(ErrorCodes).toContain('NOT_FOUND');
    expect(ErrorCodes).toContain('CONFLICT');
    expect(ErrorCodes).toContain('PAYLOAD_TOO_LARGE');
    expect(ErrorCodes).toContain('UNSUPPORTED_MEDIA_TYPE');
    expect(ErrorCodes).toContain('RATE_LIMITED');
    expect(ErrorCodes).toContain('INTERNAL');
    expect(ErrorCodes).toContain('PRECONDITION_REQUIRED');
  });
});

describe('Milestone M1 — Text Sanitization & Injection Defense (SEC-030, SEC-031, SEC-033)', () => {
  const schema = createPlainTextSchema({ min: 2, max: 50 });
  const multilineSchema = createPlainTextSchema({ min: 2, max: 200, multiline: true });

  it('normalizes to NFC and trims whitespace', () => {
    const raw = '  Caf\u0065\u0301  '; // e + combining acute
    const res = schema.safeParse(raw);
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data).toBe('Caf\u00E9'); // Normalized NFC
    }
  });

  it('rejects NoSQL injection operator objects like {"$gt": ""}', () => {
    // SEC-031 testing
    const nosqlPayload = { $gt: '' };
    expect(schema.safeParse(nosqlPayload).success).toBe(false);
    expect(EmailSchema.safeParse(nosqlPayload).success).toBe(false);
    expect(LoginPasswordSchema.safeParse(nosqlPayload).success).toBe(false);
  });

  it('allows legitimate text with angle brackets like "budget < 5 lakh and > 2 lakh" while rejecting HTML tags and unclosed "<script"', () => {
    // Legitimate plain-text comparisons must succeed
    expect(schema.safeParse('budget < 5 lakh and > 2 lakh').success).toBe(true);
    expect(schema.safeParse('Normal text < with a literal bracket >').success).toBe(true);
    expect(schema.safeParse('score >= 90 and score <= 100').success).toBe(true);

    // Stricter tag detector rejects HTML tags
    expect(schema.safeParse('<script>alert(1)</script>').success).toBe(false);
    expect(schema.safeParse('<b>bold text</b>').success).toBe(false);
    expect(schema.safeParse('closing tag only </div>').success).toBe(false);
    expect(schema.safeParse('<img src=x onerror=alert(1)>').success).toBe(false);
    expect(schema.safeParse('<a href="https://evil.com">click</a>').success).toBe(false);

    // Stricter tag detector catches unclosed <script
    expect(schema.safeParse('<script').success).toBe(false);
    expect(schema.safeParse('<script console.log(1)').success).toBe(false);
    expect(schema.safeParse('<script src="malicious.js"').success).toBe(false);
  });

  it('enforces per-field tag policy: lead message allows angle brackets while admin content rejects tags', () => {
    // PublicLeadSubmission allows angle brackets in message (rendered as text, escaped in emails)
    const validLeadBase = {
      name: 'John Doe',
      email: 'john@example.com',
      interestCategory: 'security' as const,
      consent: true as const,
      turnstileToken: 'cf-token',
      website: '',
    };

    const leadWithAngleBrackets = {
      ...validLeadBase,
      message: 'Need help with budget < 5 lakh and > 2 lakh and math expressions like x < y.',
    };
    expect(PublicLeadSubmissionSchema.safeParse(leadWithAngleBrackets).success).toBe(true);

    // Lead message still enforces control character and bidi override defenses
    const leadWithControlChar = {
      ...validLeadBase,
      message: 'Message with control char \x00 in content here.',
    };
    expect(PublicLeadSubmissionSchema.safeParse(leadWithControlChar).success).toBe(false);

    const leadWithBidi = {
      ...validLeadBase,
      message: 'Message with bidi override \u202E reverse text here.',
    };
    expect(PublicLeadSubmissionSchema.safeParse(leadWithBidi).success).toBe(false);

    // Admin-authored content strictly rejects HTML tags
    const adminServiceWithTag = {
      title: 'Valid Service Title',
      slug: 'valid-service-title',
      category: 'security' as const,
      group: '507f1f77bcf86cd799439011',
      summary: 'Summary with an injected <b>tag</b> inside it.',
      overview: ['Overview paragraph 1.'],
      iconKey: 'shield-check' as const,
    };
    expect(CreateServiceSchema.safeParse(adminServiceWithTag).success).toBe(false);

    const adminNoteWithScript = {
      text: 'Note containing <script unclosed payload',
    };
    expect(AddLeadNoteRequestSchema.safeParse(adminNoteWithScript).success).toBe(false);
  });

  it('rejects Unicode bidirectional override characters (Trojan Source / RTL spoofing)', () => {
    expect(schema.safeParse('safe\u202Ereversed').success).toBe(false); // RLO
    expect(schema.safeParse('safe\u202Btest').success).toBe(false); // RLE
    expect(schema.safeParse('safe\u2066isolate').success).toBe(false); // LRI
  });

  it('rejects control characters in single-line and multiline fields', () => {
    expect(schema.safeParse('text with null \x00 byte').success).toBe(false);
    expect(schema.safeParse('text with backspace \x08 byte').success).toBe(false);
    expect(schema.safeParse('single line with \n newline').success).toBe(false);

    // Multiline allows newline and carriage return, but blocks other control characters
    expect(multilineSchema.safeParse('Line 1\nLine 2\r\nLine 3').success).toBe(true);
    expect(multilineSchema.safeParse('Line 1\x00with null').success).toBe(false);
  });
});

describe('Milestone M1 — Password, MFA & Email Limits', () => {
  it('enforces email constraints (lowercased, max 254, RFC valid)', () => {
    const valid = EmailSchema.safeParse('  ADMIN@Domain.COM  ');
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data).toBe('admin@domain.com');
    }

    expect(EmailSchema.safeParse('notanemail').success).toBe(false);
    expect(EmailSchema.safeParse('a'.repeat(250) + '@example.com').success).toBe(false); // > 254 chars
  });

  it('enforces login password limits (max 128)', () => {
    expect(LoginPasswordSchema.safeParse('p').success).toBe(true);
    expect(LoginPasswordSchema.safeParse('a'.repeat(128)).success).toBe(true);
    expect(LoginPasswordSchema.safeParse('a'.repeat(129)).success).toBe(false);
  });

  it('enforces new password limits (12 to 128 chars)', () => {
    expect(NewPasswordSchema.safeParse('short11char').success).toBe(false);
    expect(NewPasswordSchema.safeParse('validpassword12').success).toBe(true);
    expect(NewPasswordSchema.safeParse('a'.repeat(128)).success).toBe(true);
    expect(NewPasswordSchema.safeParse('a'.repeat(129)).success).toBe(false);
  });

  it('validates exact MFA code format (6-digit TOTP or 16 Crockford Base32 recovery code)', () => {
    expect(MfaCodeSchema.safeParse('123456').success).toBe(true);
    expect(MfaCodeSchema.safeParse('ABCD-EFGH-JKMN-PQRS').success).toBe(true); // 16 chars with hyphens
    expect(MfaCodeSchema.safeParse('ABCDEFGHJKMNPQRS').success).toBe(true); // 16 chars raw

    expect(MfaCodeSchema.safeParse('12345').success).toBe(false); // 5 digits
    expect(MfaCodeSchema.safeParse('1234567').success).toBe(false); // 7 digits
    expect(MfaCodeSchema.safeParse('short').success).toBe(false);
    expect(MfaCodeSchema.safeParse('toolongrecoverycode123456789').success).toBe(false);

    // Test Crockford recovery code normalization
    expect(normalizeRecoveryCode('abcd-efgh-jkmn-pqrs')).toBe('ABCDEFGHJKMNPQRS');
    expect(normalizeRecoveryCode('OiLo-1234-abcd-efgh')).toBe('01101234ABCDEFGH');
  });

  it('validates invite token format (32 to 64 URL-safe characters)', () => {
    expect(InviteTokenSchema.safeParse('a'.repeat(32)).success).toBe(true);
    expect(InviteTokenSchema.safeParse('Abc_123-token_valid_format_64char_long_example_test_key_sample12').success).toBe(true);
    expect(InviteTokenSchema.safeParse('short').success).toBe(false);
    expect(InviteTokenSchema.safeParse('invalid spaces inside token 1234567890123456').success).toBe(false);
  });
});

describe('Milestone M1 — SafeUser & Public DTOs (Absence of Sensitive Fields)', () => {
  it('SafeUserSchema rejects sensitive passwordHash and MFA secret fields', () => {
    const validUser = {
      id: '507f1f77bcf86cd799439011',
      email: 'admin@domain.com',
      name: 'Site Admin',
      role: 'admin',
      isActive: true,
      lastLoginAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    expect(SafeUserSchema.safeParse(validUser).success).toBe(true);

    // Rejection of unknown sensitive fields
    expect(
      SafeUserSchema.safeParse({
        ...validUser,
        passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$dummyhash',
      }).success,
    ).toBe(false);

    expect(
      SafeUserSchema.safeParse({
        ...validUser,
        mfa: { enabled: true, secretEnc: 'secret' },
      }).success,
    ).toBe(false);
  });

  it('PublicServiceCardSchema only allows card fields and rejects internal flags', () => {
    const validCard = {
      title: 'Vulnerability Assessment',
      slug: 'vulnerability-assessment',
      category: 'security',
      group: { slug: 'assessment', name: 'Assessment Group' },
      summary: 'Comprehensive evaluation of security flaws.',
      iconKey: 'shield-check',
      order: 1,
    };
    expect(PublicServiceCardSchema.safeParse(validCard).success).toBe(true);

    // Never accept draft status, createdBy, or internal audit fields
    expect(
      PublicServiceCardSchema.safeParse({
        ...validCard,
        status: 'draft',
      }).success,
    ).toBe(false);

    expect(
      PublicServiceCardSchema.safeParse({
        ...validCard,
        createdBy: '507f1f77bcf86cd799439011',
      }).success,
    ).toBe(false);
  });

  it('PublicTeamMemberSchema and PublicFaqSchema omit draft/publishing metadata', () => {
    const validTeam = {
      id: '507f1f77bcf86cd799439011',
      name: 'Alice Smith',
      roleTitle: 'Lead Security Engineer',
      bio: 'Experienced penetration tester.',
      credentials: ['CISSP', 'OSCP'],
      initials: 'AS',
      order: 1,
    };
    expect(PublicTeamMemberSchema.safeParse(validTeam).success).toBe(true);
    expect(PublicTeamMemberSchema.safeParse({ ...validTeam, status: 'draft' }).success).toBe(false);

    const validFaq = {
      id: '507f1f77bcf86cd799439011',
      question: 'How do you handle client data?',
      answer: 'All data is encrypted in transit and at rest.',
      scope: 'contact',
      order: 1,
    };
    expect(PublicFaqSchema.safeParse(validFaq).success).toBe(true);
    expect(PublicFaqSchema.safeParse({ ...validFaq, status: 'draft' }).success).toBe(false);
  });

  it('validates ServiceGroupSchema, CreateServiceSchema, and PublicServiceDetailSchema', () => {
    const validGroup = {
      id: '507f1f77bcf86cd799439011',
      name: 'Assessment & Advisory',
      slug: 'assessment-advisory',
      category: 'security',
      order: 1,
    };
    expect(ServiceGroupSchema.safeParse(validGroup).success).toBe(true);

    const validCreateService = {
      title: 'Cloud Penetration Testing',
      slug: 'cloud-penetration-testing',
      category: 'security',
      group: '507f1f77bcf86cd799439011',
      summary: 'Thorough penetration testing for cloud infrastructure.',
      overview: ['First paragraph of cloud pentest overview.'],
      audience: [{ title: 'CTOs', text: 'Leaders needing cloud assurance' }],
      deliverables: ['Executive Report', 'Technical Remediation Plan'],
      processSteps: [{ title: 'Scoping', text: 'Define targets and ROE' }],
      standards: ['OWASP Top 10', 'CIS Benchmarks'],
      faqs: [{ question: 'How long does it take?', answer: 'Typically 1-2 weeks.' }],
      iconKey: 'cloud',
      relatedServices: [],
      order: 1,
    };
    expect(CreateServiceSchema.safeParse(validCreateService).success).toBe(true);

    const validPublicDetail = {
      title: 'Cloud Penetration Testing',
      slug: 'cloud-penetration-testing',
      category: 'security',
      group: { slug: 'cloud-security', name: 'Cloud Security' },
      summary: 'Thorough penetration testing for cloud infrastructure.',
      overview: ['First paragraph of cloud pentest overview.'],
      audience: [{ title: 'CTOs', text: 'Leaders needing cloud assurance' }],
      deliverables: ['Executive Report', 'Technical Remediation Plan'],
      processSteps: [{ title: 'Scoping', text: 'Define targets and ROE' }],
      standards: ['OWASP Top 10'],
      faqs: [{ question: 'How long does it take?', answer: 'Typically 1-2 weeks.' }],
      iconKey: 'cloud',
      relatedServices: [],
      publishedAt: new Date(),
    };
    expect(PublicServiceDetailSchema.safeParse(validPublicDetail).success).toBe(true);
    // Draft status must be rejected on public detail schema
    expect(PublicServiceDetailSchema.safeParse({ ...validPublicDetail, status: 'draft' }).success).toBe(false);
  });
});

describe('Milestone M1 — Settings Map & Unknown Key Rejection', () => {
  it('contains all 7 settings schemas and rejects unknown setting keys', () => {
    expect(SettingKeys).toHaveLength(7);
    expect(SettingSchemaMap['site.contact']).toBeDefined();
    expect(SettingSchemaMap['site.social']).toBeDefined();
    expect(SettingSchemaMap['site.notifications']).toBeDefined();
    expect(SettingSchemaMap['home.hero']).toBeDefined();
    expect(SettingSchemaMap['home.trustItems']).toBeDefined();
    expect(SettingSchemaMap['home.engagement']).toBeDefined();
    expect(SettingSchemaMap['company.story']).toBeDefined();

    expect(getSettingSchema('site.contact')).toBeDefined();
    expect(getSettingSchema('unknown.key')).toBeUndefined();
  });

  it('validates site.notifications recipients (1 to 5 emails)', () => {
    const schema = SettingSchemaMap['site.notifications'];
    expect(schema.safeParse({ leadRecipients: ['alerts@company.com'] }).success).toBe(true);
    expect(schema.safeParse({ leadRecipients: [] }).success).toBe(false);
    expect(
      schema.safeParse({
        leadRecipients: [
          'a1@c.com',
          'a2@c.com',
          'a3@c.com',
          'a4@c.com',
          'a5@c.com',
          'a6@c.com',
        ],
      }).success,
    ).toBe(false);
  });
});

describe('Milestone M1 — Public Leads & Strict Unknown Field Rejection', () => {
  it('validates public lead submission without budgetRange (removed in v1)', () => {
    const validLead = {
      name: 'John Doe',
      email: 'john@example.com',
      company: 'Acme Corp',
      phone: '+1 555 123 4567',
      interestCategory: 'security',
      serviceSlug: 'threat-modeling',
      message: 'We are looking for a security audit for our core services.',
      consent: true,
      turnstileToken: 'cf-test-token-12345',
      website: '', // Honeypot empty
    };
    expect(PublicLeadSubmissionSchema.safeParse(validLead).success).toBe(true);

    // If budgetRange is passed, it is rejected by strict validation
    expect(
      PublicLeadSubmissionSchema.safeParse({
        ...validLead,
        budgetRange: '$10k - $25k',
      }).success,
    ).toBe(false);

    // If consent is not true, it fails
    expect(
      PublicLeadSubmissionSchema.safeParse({
        ...validLead,
        consent: false,
      }).success,
    ).toBe(false);

    // If message is too short (< 10 chars), it fails
    expect(
      PublicLeadSubmissionSchema.safeParse({
        ...validLead,
        message: 'Short',
      }).success,
    ).toBe(false);
  });

  it('PaginationQuerySchema coerces strings and clamps limits', () => {
    const parsed = PaginationQuerySchema.parse({ page: '3', limit: '40' });
    expect(parsed).toEqual({ page: 3, limit: 40 });

    const defaults = PaginationQuerySchema.parse({});
    expect(defaults).toEqual({ page: 1, limit: 20 });

    // Limit over 50 fails
    expect(PaginationQuerySchema.safeParse({ limit: '51' }).success).toBe(false);
    // Page < 1 fails
    expect(PaginationQuerySchema.safeParse({ page: '0' }).success).toBe(false);
  });

  it('rejects unknown fields on all strict schemas', () => {
    expect(
      LoginRequestSchema.safeParse({
        email: 'admin@site.com',
        password: 'password12345',
        unexpectedField: 'malicious',
      }).success,
    ).toBe(false);

    expect(
      CreateServiceGroupSchema.safeParse({
        name: 'Assess',
        slug: 'assess',
        category: 'security',
        order: 1,
        role: 'admin',
      }).success,
    ).toBe(false);
  });
});

describe('Milestone M1.1 — Table-Driven NoSQL Injection Defense (SEC-031)', () => {
  const nosqlPayloads = [
    { name: '{"$gt": ""}', payload: { $gt: '' } },
    { name: '{"$ne": null}', payload: { $ne: null } },
    { name: '["$gt", "admin"]', payload: ['$gt', 'admin'] },
    { name: '{"$regex": ".*"}', payload: { $regex: '.*' } },
    { name: 'nested object {"nested": {"$gt": ""}}', payload: { nested: { $gt: '' } } },
  ];

  interface RequestSchemaTestSpec {
    name: string;
    schema: { safeParse: (data: unknown) => { success: boolean } };
    validPayload: Record<string, unknown> | Array<unknown>;
    stringFields: string[];
  }

  const requestSchemas: RequestSchemaTestSpec[] = [
    {
      name: 'LoginRequestSchema',
      schema: LoginRequestSchema,
      validPayload: { email: 'admin@domain.com', password: 'ValidPassword123' },
      stringFields: ['email', 'password'],
    },
    {
      name: 'MfaVerifyRequestSchema',
      schema: MfaVerifyRequestSchema,
      validPayload: { code: '123456' },
      stringFields: ['code'],
    },
    {
      name: 'ChangePasswordRequestSchema',
      schema: ChangePasswordRequestSchema,
      validPayload: { currentPassword: 'OldPassword123', newPassword: 'NewPassword1234' },
      stringFields: ['currentPassword', 'newPassword'],
    },
    {
      name: 'AcceptInviteRequestSchema',
      schema: AcceptInviteRequestSchema,
      validPayload: { token: 'a'.repeat(32), name: 'Admin User', password: 'NewPassword1234' },
      stringFields: ['token', 'name', 'password'],
    },
    {
      name: 'InviteUserRequestSchema',
      schema: InviteUserRequestSchema,
      validPayload: { email: 'newadmin@domain.com', name: 'New Admin', role: 'admin' },
      stringFields: ['email', 'name', 'role'],
    },
    {
      name: 'UpdateUserStatusRequestSchema',
      schema: UpdateUserStatusRequestSchema,
      validPayload: { isActive: false },
      stringFields: [],
    },
    {
      name: 'CreateServiceGroupSchema',
      schema: CreateServiceGroupSchema,
      validPayload: { name: 'Advisory Group', slug: 'advisory-group', category: 'security', order: 1 },
      stringFields: ['name', 'slug', 'category'],
    },
    {
      name: 'UpdateServiceGroupSchema',
      schema: UpdateServiceGroupSchema,
      validPayload: { name: 'Updated Advisory', slug: 'updated-advisory', order: 2 },
      stringFields: ['name', 'slug'],
    },
    {
      name: 'CreateServiceSchema',
      schema: CreateServiceSchema,
      validPayload: {
        title: 'Cloud Penetration Testing',
        slug: 'cloud-penetration-testing',
        category: 'security',
        group: '507f1f77bcf86cd799439011',
        summary: 'Thorough penetration testing for cloud infrastructure.',
        overview: ['First paragraph of cloud pentest overview.'],
        audience: [{ title: 'CTOs', text: 'Leaders needing cloud assurance' }],
        deliverables: ['Executive Report'],
        processSteps: [{ title: 'Scoping', text: 'Define targets and ROE' }],
        standards: ['OWASP Top 10'],
        faqs: [{ question: 'How long does it take?', answer: 'Typically 1-2 weeks.' }],
        iconKey: 'cloud',
        relatedServices: [],
        order: 1,
      },
      stringFields: ['title', 'slug', 'category', 'group', 'summary', 'iconKey'],
    },
    {
      name: 'UpdateServiceSchema',
      schema: UpdateServiceSchema,
      validPayload: {
        title: 'Updated Service Title',
        slug: 'updated-service-title',
        summary: 'Updated summary for the service exceeding twenty chars.',
      },
      stringFields: ['title', 'slug', 'summary'],
    },
    {
      name: 'CreateTeamMemberSchema',
      schema: CreateTeamMemberSchema,
      validPayload: {
        name: 'Alice Security',
        roleTitle: 'Lead Security Engineer',
        bio: 'Experienced penetration tester and researcher.',
        credentials: ['CISSP'],
        order: 1,
        status: 'draft',
      },
      stringFields: ['name', 'roleTitle', 'bio', 'status'],
    },
    {
      name: 'UpdateTeamMemberSchema',
      schema: UpdateTeamMemberSchema,
      validPayload: {
        name: 'Alice Architect',
        roleTitle: 'Principal Security Architect',
        bio: 'Updated bio exceeding the minimum requirement.',
      },
      stringFields: ['name', 'roleTitle', 'bio'],
    },
    {
      name: 'CreateFaqSchema',
      schema: CreateFaqSchema,
      validPayload: {
        question: 'Do you offer round-the-clock incident support?',
        answer: 'Yes, incident clients receive dedicated on-call response.',
        scope: 'contact',
        order: 1,
        status: 'draft',
      },
      stringFields: ['question', 'answer', 'scope', 'status'],
    },
    {
      name: 'UpdateFaqSchema',
      schema: UpdateFaqSchema,
      validPayload: {
        question: 'Updated frequently asked question here?',
        answer: 'Updated answer for the inquiry with sufficient length.',
      },
      stringFields: ['question', 'answer'],
    },
    {
      name: 'PublicLeadSubmissionSchema',
      schema: PublicLeadSubmissionSchema,
      validPayload: {
        name: 'John Doe',
        email: 'john@example.com',
        company: 'Acme Corp',
        phone: '+1 555 123 4567',
        interestCategory: 'security',
        serviceSlug: 'cloud-security',
        message: 'Looking for a comprehensive cloud security assessment.',
        consent: true,
        turnstileToken: 'cf-test-token-12345',
        website: '',
      },
      stringFields: [
        'name',
        'email',
        'company',
        'phone',
        'interestCategory',
        'serviceSlug',
        'message',
        'turnstileToken',
        'website',
      ],
    },
    {
      name: 'AddLeadNoteRequestSchema',
      schema: AddLeadNoteRequestSchema,
      validPayload: { text: 'Spoke with client on phone; scheduled review.' },
      stringFields: ['text'],
    },
    {
      name: 'UpdateLeadStatusRequestSchema',
      schema: UpdateLeadStatusRequestSchema,
      validPayload: { status: 'qualified' },
      stringFields: ['status'],
    },
    {
      name: 'QueryAuditLogsSchema',
      schema: QueryAuditLogsSchema,
      validPayload: { entityType: 'service', actor: '507f1f77bcf86cd799439011', page: 1, limit: 10 },
      stringFields: ['entityType', 'actor'],
    },
    {
      name: 'PaginationQuerySchema',
      schema: PaginationQuerySchema,
      validPayload: { page: 1, limit: 20 },
      stringFields: [],
    },
  ];

  it('rejects top-level NoSQL injection payloads across all request schemas', () => {
    for (const { name, schema } of requestSchemas) {
      for (const { name: payloadName, payload } of nosqlPayloads) {
        const result = schema.safeParse(payload);
        expect(result.success, `${name} must reject top-level payload ${payloadName}`).toBe(false);
      }
    }
  });

  it('table-driven rejection of NoSQL operator payloads across every string field in every request schema', () => {
    for (const spec of requestSchemas) {
      if (Array.isArray(spec.validPayload)) continue;
      for (const field of spec.stringFields) {
        for (const { name: payloadName, payload } of nosqlPayloads) {
          const injected = { ...spec.validPayload, [field]: payload };
          const result = spec.schema.safeParse(injected);
          expect(
            result.success,
            `${spec.name} field "${field}" must reject ${payloadName}`,
          ).toBe(false);
        }
      }
    }
  });

  it('ReorderServicesRequestSchema rejects NoSQL operator payloads in array item fields', () => {
    for (const { name: payloadName, payload } of nosqlPayloads) {
      expect(
        ReorderServicesRequestSchema.safeParse([{ id: payload, order: 1 }]).success,
        `ReorderServicesRequestSchema item.id must reject ${payloadName}`,
      ).toBe(false);

      expect(
        ReorderServicesRequestSchema.safeParse(payload).success,
        `ReorderServicesRequestSchema top-level must reject ${payloadName}`,
      ).toBe(false);
    }
  });
});

describe('Milestone M1.1 — SafeUser and Public DTO Exclusion of Sensitive Fields (SEC-021, SEC-030)', () => {
  const sensitiveFields = [
    { field: 'passwordHash', value: '$argon2id$v=19$m=65536,t=3,p=4$dummyhash' },
    { field: 'mfa', value: { enabled: true, secretEnc: 'encrypted_secret' } },
    { field: 'status', value: 'draft' },
    { field: 'createdBy', value: '507f1f77bcf86cd799439011' },
    { field: 'updatedBy', value: '507f1f77bcf86cd799439011' },
    { field: 'ipHash', value: 'salted_hmac_hash_value' },
    { field: 'notes', value: [{ text: 'internal note' }] },
  ];

  const safeSchemas = [
    {
      name: 'SafeUserSchema',
      schema: SafeUserSchema,
      validPayload: {
        id: '507f1f77bcf86cd799439011',
        email: 'admin@domain.com',
        name: 'Site Admin',
        role: 'admin',
        isActive: true,
        lastLoginAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    {
      name: 'PublicServiceCardSchema',
      schema: PublicServiceCardSchema,
      validPayload: {
        title: 'Vulnerability Assessment',
        slug: 'vulnerability-assessment',
        category: 'security',
        group: { slug: 'assessment', name: 'Assessment Group' },
        summary: 'Comprehensive evaluation of security flaws.',
        iconKey: 'shield-check',
        order: 1,
      },
    },
    {
      name: 'PublicServiceDetailSchema',
      schema: PublicServiceDetailSchema,
      validPayload: {
        title: 'Cloud Penetration Testing',
        slug: 'cloud-penetration-testing',
        category: 'security',
        group: { slug: 'cloud-security', name: 'Cloud Security' },
        summary: 'Thorough penetration testing for cloud infrastructure.',
        overview: ['First paragraph of cloud pentest overview.'],
        audience: [{ title: 'CTOs', text: 'Leaders needing cloud assurance' }],
        deliverables: ['Executive Report'],
        processSteps: [{ title: 'Scoping', text: 'Define targets and ROE' }],
        standards: ['OWASP Top 10'],
        faqs: [{ question: 'How long does it take?', answer: 'Typically 1-2 weeks.' }],
        iconKey: 'cloud',
        relatedServices: [],
        publishedAt: new Date(),
      },
    },
    {
      name: 'PublicTeamMemberSchema',
      schema: PublicTeamMemberSchema,
      validPayload: {
        id: '507f1f77bcf86cd799439011',
        name: 'Alice Smith',
        roleTitle: 'Lead Security Engineer',
        bio: 'Experienced penetration tester.',
        credentials: ['CISSP', 'OSCP'],
        initials: 'AS',
        order: 1,
      },
    },
    {
      name: 'PublicFaqSchema',
      schema: PublicFaqSchema,
      validPayload: {
        id: '507f1f77bcf86cd799439011',
        question: 'How do you handle client data?',
        answer: 'All data is encrypted in transit and at rest.',
        scope: 'contact',
        order: 1,
      },
    },
    {
      name: 'PublicLeadSubmissionSchema',
      schema: PublicLeadSubmissionSchema,
      validPayload: {
        name: 'John Doe',
        email: 'john@example.com',
        interestCategory: 'security',
        message: 'Looking for security audit services for enterprise.',
        consent: true,
        turnstileToken: 'cf-test-token-valid',
        website: '',
      },
    },
  ];

  it('SafeUser and every Public* schema validate their baseline legitimate payloads', () => {
    for (const { name, schema, validPayload } of safeSchemas) {
      const result = schema.safeParse(validPayload);
      expect(result.success, `${name} baseline must be valid`).toBe(true);
    }
  });

  it('SafeUser and every Public* schema strictly exclude passwordHash, mfa, status, createdBy, updatedBy, ipHash, notes', () => {
    for (const { name, schema, validPayload } of safeSchemas) {
      for (const { field, value } of sensitiveFields) {
        const payloadWithSensitiveField = { ...validPayload, [field]: value };
        const result = schema.safeParse(payloadWithSensitiveField);
        expect(
          result.success,
          `${name} must reject sensitive field "${field}"`,
        ).toBe(false);
      }
    }
  });
});

