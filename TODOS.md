# TODOS

Deferred from the course PDF flyer (`docs/designs/course-pdf.md`).

## Course PDF flyer
- [ ] **Batch catalog PDF** (L): export several courses from the list page into one catalog document. Reuse `buildCourseFlyer` and `loadFlyerFont`.
- [ ] **Unpublished / expired export warning** (S): warn or block when the course is not currently published, since the QR may point at a 404. Needs product input; until then export is allowed.
- [ ] **List-row export action** (M): a second entry point on the course list. Needs a get-by-id fetch because list rows lack long text and certifications.
- [ ] **Logo branding** (S): header logo on the flyer. No logo asset exists in `public/` yet.
- [ ] **Per-stage fix text** (S): tell the user what to do for each `PDF_*` code (retry, reload for `PDF_CHUNK`, contact IT for `PDF_FONT`) instead of the generic message.
- [ ] **In-product preview** (M): open the flyer in a preview before downloading.
