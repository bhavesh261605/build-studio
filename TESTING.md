# Testing

## Strategy
- **Unit (Vitest)**: the verification rules engine and validators are pure functions, covering valid upload, invalid type, oversize, magic-byte sniffing, exact duplicate across accounts, repeat upload, similar templates, missing details, pending, company-confirmed, company-disputed, record mismatch, inconsistent compensation, date order, issuer domain, unknown reference.
- **Authorisation** is enforced in Postgres (RLS + security-definer functions); see SECURITY.md.

## Commands
- `bunx vitest run` — all unit tests.

## Executed results (29 Nov 2026)
- `src/test/verification-rules.test.ts`: 22 passed, 0 failed.

## Known limitations
- No Playwright end-to-end or database-level authorisation tests yet (consent expiry/revocation, cross-tenant access). These need seeded test accounts.
