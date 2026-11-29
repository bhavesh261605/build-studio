# OfferTrust security

## Threat model
- Forged / reused offer letters, impersonated recruiters, look-alike domains.
- Unauthorised reading of other users' documents or compensation (IDOR, direct API calls).
- Privilege escalation (self-assigning moderator), tampering with audit history.
- Public defamation through unreviewed accusations.

## Controls (implemented)
- **Auth**: email/password with email confirmation, password reset, Google and Lovable sign-in. Sessions are validated server-side (`requireSupabaseAuth`).
- **Roles** live in `user_roles`, checked with `has_role()` (security definer). Self-signup can choose only candidate / HR / company admin; moderator is granted manually.
- **Row-level security** on every table; `document_fingerprints` has no client policy at all.
- **Documents** are inserted only by server code after hashing (no client INSERT grant). SHA-256 is computed on the server from the stored bytes; magic bytes are checked so renamed files are rejected. 10 MB / PDF·JPG·PNG limits enforced in the browser, the bucket and the server.
- **Storage** buckets are private; paths are namespaced by user id and enforced by storage policies; downloads use 60-second signed URLs.
- **Compensation** is never exposed by table reads. HR reads only through `get_shared_compensation()`, which checks approved status, expiry and revocation on every call, returns only granted fields and writes an access log.
- **Moderation** functions (`moderate_report`, `review_company`, `decide_appeal`, `set_company_suspension`) re-check the moderator role in the database and require a written reason. Registry entries require evidence.
- **Audit log** is append-only: no INSERT/UPDATE/DELETE grant for users; written by `write_audit()` (service role / definer only). Metadata excludes document contents and salary figures.
- **Rate limits**: uploads 20/h, AI extraction 10/h, consent requests 20/h per user.
- **Enumeration**: consent requests respond identically whether or not the email exists.
- Inputs validated with Zod on the client and server and with CHECK constraints in the database.

## Known limitations
- No encryption beyond the platform's default at-rest/in-transit encryption.
- Rate limits are per-user counts, not IP-based.
- AI extraction output is advisory; the rules engine decides status.
- Document tamper analysis is rule-based (consistency checks); no pixel-level forensics or PDF metadata parsing yet.
- Account deletion is not self-service yet.
