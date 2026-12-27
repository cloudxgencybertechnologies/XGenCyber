# Service Page Structured Content Guide

This document describes the structured section architecture for service detail pages (`/services/[slug]`) and their management in the administrative panel as introduced in M12-8.

---

## 1. Structured Sections Overview

In addition to core service metadata (title, slug, category, group, summary, overview, audience, standards, faqs, seo), services support four structured visual sections:

1. **Benefits ("Benefits of <Service name>")**
   - 4-up card grid (`grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6`)
   - Category/service icon tile, bold title, clean body, soft card border (`border-slate/15 bg-white`)
2. **Methodology ("Our Methodology")**
   - Numbered columns (`01..0N`) with thin top rule (`border-t border-slate/20 pt-4`)
   - Step name and short description
3. **Why Partner ("Why Partner With Us")**
   - Desktop two-column layout: left = intro paragraph + "Why Choose Us" eyebrow; right = 2xN grid of reasons
4. **Deliverables ("What You Will Receive")**
   - 3-column checklist cards (`grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6`)
   - Checkmark icon, bold deliverable title, description
5. **Hero Intro**
   - Reuses existing `summary` field (20–160 chars); never duplicated

---

## 2. Field Specifications and Bounds

All string fields validate with `createPlainTextSchema`. HTML tags, bidirectional override characters, and control characters are rejected.

| Section | Field | Type | Bounds / Limits | Rules |
| :--- | :--- | :--- | :--- | :--- |
| **Hero** | `summary` | `string` | 20–160 characters | Reused as hero lead paragraph |
| **Benefits** | `intro` | `string` (optional) | 0–140 characters | Introductory context above grid |
| | `items` | `array` | 0–6 items | Section renders only if items >= 1 |
| | `items[].title` | `string` | 3–60 characters | Rendered as H3 |
| | `items[].description`| `string` | 10–200 characters | Explanatory benefit body |
| **Methodology** | `steps` | `array` | 0–6 steps | Numbered 01..0N; top rule |
| | `steps[].name` | `string` | 2–50 characters | Rendered as H3 |
| | `steps[].description` | `string` | 10–200 characters | Stage description |
| **Why Partner** | `intro` | `string` (optional) | 0–300 characters | Left-column paragraph |
| | `reasons` | `array` | 0–6 items | 2xN grid on right |
| | `reasons[].title` | `string` | 3–60 characters | Rendered as H3 |
| | `reasons[].supportingLine` | `string` (optional) | 0–140 characters | Secondary supporting text |
| **Deliverables** | `items` | `array` | 0–8 items | 3-column checklist cards |
| | `items[].title` | `string` | 3–60 characters | Rendered as H3 |
| | `items[].description` | `string` (optional) | 0–160 characters | Supporting deliverable detail |

---

## 3. Publish Validation & Content Honesty

- **Placeholder Rejection**: Publishing is rejected (`400 VALIDATION_ERROR`) if any string in `benefits`, `methodology`, `whyPartner`, or `deliverables` contains bracketed placeholder tokens (e.g. `[TO BE WRITTEN]`, `[X]`, `[DELIVERABLE]`).
- **Empty Gracefulness**: Structured sections are completely optional. Existing services with empty or undefined structured sections continue to work and publish without error.
- **Conditional Rendering**: On the public site, a section renders **only** when it has >= 1 valid, real content item. Fallback sample services render none of the new sections.

---

## 4. Example Payload: Threat Intelligence Platform

```json
{
  "title": "Threat Intelligence Platform",
  "slug": "threat-intelligence-platform",
  "category": "security",
  "group": "507f1f77bcf86cd799439011",
  "summary": "Actionable real-time intelligence on external adversary threats and attack infrastructure.",
  "overview": [
    "Our Threat Intelligence Platform aggregates, verifies, and analyzes emerging adversary activity to protect critical systems."
  ],
  "iconKey": "globe",
  "benefits": {
    "intro": "Critical threat visibility and automated indicator ingestion for security operations.",
    "items": [
      {
        "title": "Early Adversary Warning",
        "description": "Detect adversary infrastructure and command-and-control nodes before campaigns launch."
      },
      {
        "title": "High-Fidelity IOCs",
        "description": "Analyst-vetted indicators formatted for automated ingestion into SIEM and EDR platforms."
      },
      {
        "title": "Threat Actor Tracking",
        "description": "Continuous monitoring of targeted threat groups, tooling, and observed tactics."
      },
      {
        "title": "Reduced False Positives",
        "description": "Multi-source corroboration ensures your SOC focuses strictly on verified threats."
      }
    ]
  },
  "methodology": [
    {
      "name": "Collection",
      "description": "Automated ingestion from proprietary honeypots, dark web forums, and trusted telemetry."
    },
    {
      "name": "Normalization",
      "description": "Deduplication and enrichment into structured STIX/TAXII and JSON intelligence packages."
    },
    {
      "name": "Analyst Validation",
      "description": "Human-in-the-loop scoring and context attribution by offensive security practitioners."
    },
    {
      "name": "Dissemination",
      "description": "Immediate push notifications and API integration directly into defensive tooling."
    }
  ],
  "whyPartner": {
    "intro": "We combine automated collection infrastructure with deep offensive security tradecraft to deliver actionable intelligence rather than raw noise.",
    "reasons": [
      {
        "title": "Analyst-in-the-Loop",
        "supportingLine": "Every critical alert is manually verified to eliminate alert fatigue."
      },
      {
        "title": "Zero Lock-In",
        "supportingLine": "Open standards support seamless export into your existing security stack."
      },
      {
        "title": "Direct Operator Access",
        "supportingLine": "Work directly with researchers investigating active threat groups."
      },
      {
        "title": "Actionable Playbooks",
        "supportingLine": "Findings include immediate containment and detection signatures."
      }
    ]
  },
  "deliverables": [
    {
      "title": "Daily Curated IOC Feeds",
      "description": "Machine-readable indicators formatted for automated perimeter and endpoint blocking."
    },
    {
      "title": "Executive Threat Briefings",
      "description": "Bi-weekly strategic threat landscapes tailored to your vertical and technology stack."
    },
    {
      "title": "Custom Detection Rules",
      "description": "Ready-to-deploy Sigma, YARA, and Snort detection rules for newly observed tools."
    }
  ]
}
```

