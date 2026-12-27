# Security rules (always on)

- Read docs/SECURITY.md before touching auth, forms, headers, CORS, sessions, or any endpoint. Reference SEC IDs in commit messages and summaries.
- Validate every input with Zod .strict(). Never pass req.body, req.query, or req.params objects into a database query. Build queries from validated primitives.
- Whitelist fields on every create/update. Never accept role, isActive, status, or ownership fields unless the endpoint exists for that purpose.
- Admin routes: authenticate -> requireMfa -> requireRole -> csrf. Deny by default.
- Login and similar flows return one generic error. Never reveal whether an account exists.
- Never store, log, or return: passwords, hashes, session ids, TOTP secrets, recovery codes, raw IPs, tokens.
- Never use dangerouslySetInnerHTML, innerHTML, eval, new Function, or string-built SQL/Mongo operators with user data.
- No new third-party scripts, fonts, or CDN assets. No secrets in client code. Only NEXT_PUBLIC_ / VITE_ variables reach the browser, and never secrets.
- Do not weaken security settings to make a test or demo pass. If a requirement blocks you, stop and ask.
- Add a dependency only if necessary; state why, check it is maintained, and run the audit.
