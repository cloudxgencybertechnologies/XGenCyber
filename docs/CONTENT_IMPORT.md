# Content Importer Specification & Guide

The content importer (`apps/api/src/scripts/importContent.ts`) provides a dry-run first, schema-validated CLI tool to ingest owner-approved marketing copy into MongoDB.

---

## 1. Source of Truth

- **File**: `content/site-content.json`
- **Ownership**: This file is owner-supplied and owner-approved copy. It must never be altered or mutated by automated agents. If validation fails, report the exact path and validation error.

---

## 2. Ingestion Coverage

1. **Settings**:
   - Keys (`home.hero`, `home.trustItems`, `company.story`, etc.) are validated via `@site/shared` schemas (`SettingSchemaMap`).
   - Missing settings are created with `revision: 0`.
   - Existing settings are skipped by default (`SKIP-exists`) unless explicitly named in `--overwrite-settings`, where `revision` is incremented by 1.
2. **FAQs**:
   - Validated via `CreateFaqSchema` (`packages/shared/src/schemas/content.ts`).
   - Missing FAQs are inserted with `status: 'published'` and `revision: 0`, preserving the `order` specified in the JSON.
   - FAQs with matching `scope` and `question` are skipped (`SKIP-exists`) and never duplicated or altered.
3. **Services**:
   - Matched by `slug` (validated with `SlugSchema`).
   - Ingests `overview`, `audience`, `deliverables`, `processSteps`, `standards`, `faqs`, and `seo`.
   - Replaces overview and sub-items only when the stored overview is exactly `["[TO BE WRITTEN BY OWNER]"]` (`REPLACE-placeholder`), or if `--overwrite-services` is passed (`OVERWRITE`), incrementing `revision` by 1.
   - Non-placeholder services are preserved (`SKIP-edited`).
   - Structural fields are immutable through this importer: `status`, `order`, `group`, `title`, `slug`, `summary`, and `iconKey` are never modified.
4. **Team Members**:
   - The `teammembers` collection is completely untouched.

---

## 3. CLI Usage

### Dry Run (Default)
Safe inspection that connects read-only, checks schemas, prints planned actions, and makes zero database writes:
```bash
pnpm db:import-content -- --file content/site-content.json
```

### Apply Writes
Writes are strictly guarded: requires both `--apply` and `--confirm-db <dbname>` matching the active database name:
```bash
pnpm db:import-content -- --file content/site-content.json --apply --confirm-db sitedb
```

### Overwrite Options
```bash
# Overwrite specific settings that already exist:
pnpm db:import-content -- --file content/site-content.json --apply --confirm-db sitedb --overwrite-settings home.hero,home.trustItems

# Force-overwrite service overviews even if previously modified from placeholder:
pnpm db:import-content -- --file content/site-content.json --apply --confirm-db sitedb --overwrite-services
```

---

## 4. Safety & Operational Guards

- **Strict Pre-Validation**: Validates the entire payload prior to connecting or writing. If any item fails validation, all JSON paths and errors are printed and the process exits non-zero without touching the database.
- **Database Confirmation Guard**: Refuses execution if `--confirm-db` does not strictly equal `mongoose.connection.name`.
- **System Audit Logging**: Writes an immutable audit entry (`action: 'content.import'`, `entityType: 'System'`) with `actor: null` (CLI invocation) and `ipHash: 'cli:localhost'`.
- **Cache Revalidation**: Triggers cache revalidation for base paths (`['/', '/company', '/contact', '/services']`) and changed `/services/<slug>` routes in batches of at most 10 paths per request.
