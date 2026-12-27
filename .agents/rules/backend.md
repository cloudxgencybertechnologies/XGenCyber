# Backend rules (apps/api)

- Structure: routes -> controller (parse/validate, call service) -> service (logic) -> model. Only services touch models.
- Use async/await with a single error-handling path; no unhandled promise rejections. Throw typed AppError with a code from packages/shared.
- Response and error shapes exactly as in docs/API_SPEC.md. Do not invent endpoints, fields, or status codes; if something is missing from the spec, ask and propose an addition to the spec.
- Environment access only through the validated config module. No process.env in other files.
- Logging via pino with redaction; no console.log.
- Write tests (Vitest + Supertest) with each endpoint: success, validation failure, unauthorized, forbidden, and abuse cases relevant to the SEC items.
- External services (email, Turnstile, revalidation) go behind small adapters so tests can mock them.
- Never guess a library API. Check installed types or official docs.
