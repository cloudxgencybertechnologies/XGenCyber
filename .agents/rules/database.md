# Database rules (MongoDB / Mongoose)

- Schemas and indexes exactly as docs/DATA_MODEL.md. Do not add or rename fields without updating the doc first (propose the change and wait for approval).
- strict schemas; reject unknown fields; apply min/max/enum/match validators that mirror the Zod schemas.
- Enable Mongoose sanitizeFilter (verify option in installed docs). Use lean() for read-only queries. Always paginate list queries with a max limit.
- Never select passwordHash or mfa fields in a query unless the auth module needs them; never return them from any endpoint.
- Seed scripts are idempotent. Production seeding creates services as draft only.
- Migrations: write explicit, reversible scripts; never drop data without a backup note.
