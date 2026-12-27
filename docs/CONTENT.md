# CONTENT — source of truth

## Content honesty rules
1. Never invent: prices, statistics, response times, SLAs, certifications, awards, client names or logos, testimonials, team members, years of experience, or guarantees.
2. Anything not provided by the owner is written as a [BRACKET PLACEHOLDER] (example: [RESPONSE_TIME], [CERTIFICATION_NAME]).
3. Mockups on the site (dashboards, findings, transcripts) are illustrative. They must carry a visible "Illustrative sample" label and use clearly fictional data.
4. Tone: plain English, specific, short. Avoid hype words ("revolutionary", "cutting-edge", "best-in-class").
5. Do not describe methods or standards the company has not confirmed. Standards tags on a service (e.g. OWASP Top 10) are added by the admin, not assumed.

## Seed services (18)
Seed data for development. In production seeds, every service is created as status 'draft' so nothing placeholder goes live. In development seeds they may be 'published'.
Summaries below are neutral definitions, not claims. Long fields (overview, deliverables, process, FAQ) are left as [TO BE WRITTEN BY OWNER] placeholders.

### Security (category: security)
| # | Title | Slug | Group | iconKey | Summary |
|---|---|---|---|---|---|
| 1 | Web Application Penetration Testing | web-application-penetration-testing | Assess | globe | Manual and automated testing of web applications to find exploitable weaknesses before attackers do. |
| 2 | Mobile App Security Testing | mobile-app-security-testing | Assess | smartphone | Security testing of Android and iOS apps, their local storage, and the APIs they talk to. |
| 3 | Cloud Security Assessment | cloud-security-assessment | Assess | cloud | Review of cloud accounts and configuration for misconfigurations, excessive permissions, and exposed data. |
| 4 | Network Security Audit | network-security-audit | Assess | network | Review of network design, devices, and exposure to identify gaps in segmentation and access control. |
| 5 | Vulnerability Assessment | vulnerability-assessment | Assess | scan-search | Systematic scanning and review of systems to identify, rank, and report known vulnerabilities. |
| 6 | Red Team Assessment | red-team-assessment | Attack Simulation | swords | Realistic, goal-driven attack simulation to test how well people, process, and technology detect and respond. |
| 7 | Incident Response | incident-response | Respond | siren | Help with containing, investigating, and recovering from a security incident. |
| 8 | Security Awareness Training | security-awareness-training | Train | graduation-cap | Training that helps staff recognise and report common threats such as phishing. |
| 9 | Corporate Awareness Training | corporate-awareness-training | Train | users | Role-based security training programs designed for organisations and teams. |
| 10 | Cybersecurity Workshops and Sessions | cybersecurity-workshops | Train | presentation | Interactive sessions and workshops on cybersecurity topics for teams and events. |
| 11 | Cybersecurity Tools | cybersecurity-tools | Products | wrench | Security tools built or offered by [COMPANY_NAME]. [OWNER TO DEFINE WHAT TOOLS] |
Open decision: merge #8-#10 into one "Security Training" service with variants (recommended) or keep three. Ask the owner before final seed.

### AI Solutions (category: ai)
| # | Title | Slug | Group | iconKey | Summary |
|---|---|---|---|---|---|
| 12 | AI Automation Services | ai-automation-services | Automation and Agents | workflow | Automating repetitive business processes using AI and integrations. |
| 13 | AI Agent Development | ai-agent-development | Automation and Agents | bot | Design and development of AI agents that carry out tasks using tools and company data. |
| 14 | Generative AI Services | generative-ai-services | Generative and Voice | sparkles | Adding text, image, and document generation capabilities to products and workflows. |
| 15 | Voice AI Services | voice-ai-services | Generative and Voice | mic | Voice assistants and call automation built on speech recognition and synthesis. |
| 16 | AI-Powered Web Applications | ai-powered-web-applications | Build | layout-template | Web applications with AI features built into the product from the start. |
| 17 | AI Development Tools | ai-development-tools | Build | code | Tools and setups that help development teams build with AI safely and efficiently. |
| 18 | AI for Marketing | ai-for-marketing | Growth | megaphone | Using AI to support content, campaigns, and customer engagement. |

## Groups (seed)
Security: Assess, Attack Simulation, Respond, Train, Products
AI: Automation and Agents, Generative and Voice, Build, Growth

## Site copy placeholders (editable by admin via Settings)
- Hero label: CYBERSECURITY + AI
- Hero headline: We build AI, and we keep it secure.  (italic serif accent on "secure")
- Hero subtext: [OWNER TO WRITE — one plain sentence about what the company does]
- Primary CTA: Explore Services · Secondary CTA: Talk to Us · Note: [CONSULTATION_NOTE] (do not promise "free" or a duration unless the owner confirms)
- Trust strip (4 items, owner must confirm each is TRUE before launch): Reports in plain language · Clear scope before work starts · [ITEM_3] · [ITEM_4]
- How we work: Discover · Assess or Build · Deliver · Support (no timelines unless the owner provides them)
- How we engage cards: Assessment · Project · Retainer · Custom. Text: "Scope-based pricing. Request a quote." No prices.
- Home FAQ starter questions (answers written by owner): difference between vulnerability assessment and penetration test; how long a penetration test takes; startups or only large companies; who owns code and AI systems built; how test data is protected.
- CTA panel: "Start with a conversation, not a sales pitch." Button: Book a Consultation.
- Footer: [SHORT_DESCRIPTION], [CONTACT_EMAIL], links to Privacy, Terms, security.txt.

## Home Page Values ("What defines us")
Editable in `apps/web/src/content/values.json`.
Structure:
- `eyebrow`: mono eyebrow text (e.g., "OUR PILLARS").
- `headingRegular` & `headingItalic`: section h2 text with serif italic accent (e.g., "What Defines", "Us").
- `paragraph`: lead paragraph describing value proposition and strategic partnership.
- `items`: exactly 3 items: single word heading (e.g., Protect, Detect, Respond), one short line of description, and icon id (`shield-check`, `activity`, `zap`).
Rules:
- Exactly 3 items: single word heading (e.g., Protect, Detect, Respond), one short line of description.
- No superlatives ("best", "fastest", "leading", "guaranteed").
- No external claims, certifications, or statistics.
- No specific numbers or SLAs.

## Sub-pages copy & honesty rules (M7b)
- **Legal Pages (/privacy, /terms)**:
  - Must display prominent top banner: "DRAFT: pending legal review".
  - Privacy policy displays `Policy version: <webEnv.PRIVACY_POLICY_VERSION>`.
  - Discloses factually that inquiry forms use Cloudflare Turnstile (third-party bot protection).
  - Uses neutral section headers and bracket placeholders (e.g. `[PRIVACY_SECTION_TEXT]`).
  - Contains no unverified legal or regulatory compliance claims.
- **Company Page (/company)**:
  - Three engineering principles placeholders: `[PRINCIPLE_1_TITLE]` with `[PRINCIPLE_1_DESCRIPTION]`, `[PRINCIPLE_2_TITLE]`, `[PRINCIPLE_3_TITLE]`.
  - Team section: renders real team members only; when empty, shows honest notice ("Engineering team profiles will be published here") and never invented people.
  - Careers panel: displays mailto link only when contact email is real (contains no `[`), otherwise plain text.
- **Contact Page (/contact)**:
  - Three-step "What happens next" ordered list without timing claims: Review, Conversation, Proposal.
  - Response time is only displayed if provided by API without bracket placeholders.
  - Phone and email links (`tel:`, `mailto:`) rendered only when real; bracketed placeholders are rendered as plain text.
