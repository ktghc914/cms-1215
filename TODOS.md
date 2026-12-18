# TODOS

Deferred from the course PDF flyer (`docs/designs/course-pdf.md`).

## Course PDF flyer
- [ ] **Batch catalog PDF** (L): export several courses from the list page into one catalog document. Reuse `buildCourseFlyer` and `loadFlyerFont`.
- [ ] **Unpublished / expired export warning** (S): warn or block when the course is not currently published, since the QR may point at a 404. Needs product input; until then export is allowed.
- [ ] **List-row export action** (M): a second entry point on the course list. Needs a get-by-id fetch because list rows lack long text and certifications.
- [ ] **Logo branding** (S): header logo on the flyer. No logo asset exists in `public/` yet.
- [ ] **Per-stage fix text** (S): tell the user what to do for each `PDF_*` code (retry, reload for `PDF_CHUNK`, contact IT for `PDF_FONT`) instead of the generic message.
- [ ] **In-product preview** (M): open the flyer in a preview before downloading.

## Security hardening
Deferred from the security audits. The full details are kept in a local, untracked `docs/security` folder and are not published here. Label: `security`. Categories are OWASP Top 10:2025.
- [x] **S-02** · Medium · A01 · `security` — authorization hardening for business endpoints (fixed in #30)
- [x] **S-03** · Medium · A07 · `security` — initial credential handling for new accounts (fixed in #54)
- [x] **S-04** · Medium · A07 / A04 · `security` — sign-in protection and credential storage hardening (fixed in #42 and #52)
- [x] **S-05** · Medium · A07 / A01 · `security` — session lifetime and revocation (fixed in #50)
- [ ] **S-06** · Medium · A04 / A02 · `security` — secret management and token validation settings (token validation done in #46; signing key can now come from configuration in #56; removing the key from the database remains, a deployment step)
- [x] **S-07** · Medium · A02 / A04 · `security` — transport security configuration (fixed in #40)
- [x] **S-08** · Low · A09 · `security` — security event logging (fixed in #36)
- [ ] **S-09** · Low · A03 · `security` — dependency updates
- [ ] **S-10** · Low · A03 / A08 · `security` — repository and delivery pipeline controls
- [x] **S-11** · Low · A06 / A10 · `security` — hardening of the telemetry intake (fixed in #44)
- [x] **S-12** · Low · A02 · `security` — service exposure and response header configuration (fixed in #38)
- [ ] **S-13** · Low · A02 / A05 · `security` — client-side session storage and content policy (script policy done in #48; static-host headers remain)
- [x] **S-14** · Medium · A07 / A01 · `security` — account-state checks during session renewal (fixed in #25)
- [x] **S-15** · Low · A06 · `security` — request handling order hardening (fixed in #32)
- [x] **S-16** · Low · A06 · `security` — administrator account safeguards (fixed in #34)

## Token dashboard
Deferred from the token dashboard plan review.
- [ ] **Cost split by token type** (M): needs the price formula per type.
- [ ] **Filter-carrying drill-down** (S): link from the dashboard to `/token-report` keeping the filters.
