# CMS

Angular 20 + PrimeNG UI, .NET 9 Web API (Dapper), SQL Server `CMS` on `.\SQLEXPRESS`.
Schema `database\*.sql` is the source of truth; follow `spec\code-gen.convention.md` for every feature.
Layout, full conventions, testing notes, new-feature checklist: [docs/setup-notes.md](docs/setup-notes.md).

## Commands (from `src\`; PowerShell 5.1 has no `&&`, use `;`)
- API: `dotnet run --project CMS.API` (:5000, /swagger); tests: `dotnet test CMS.API.Tests`
- UI: `cd CMS.NG; ng serve` (:4200); tests: `ng test --watch=false --browsers=ChromeHeadless`
- DB: `sqlcmd -S ".\SQLEXPRESS" -E -C -d CMS -Q "..."`
- `dotnet` not found: prepend `C:\Program Files\dotnet` to PATH
- Running API locks its DLLs: build/test with `--artifacts-path <temp>`, restart the API to load new controllers

## Pinned, don't upgrade
Microsoft.Data.SqlClient 6.1.x, Swashbuckle 7.2.0, primeng 20 + @primeuix/themes 1.2.x, @angular/animations + cdk v20.

## Must-follow
- Dapper only, parameterized SQL; `RTRIM()` nchar columns; escape LIKE input.
- Routes `/api/{camelPlural}`, `POST .../query`, PUT with key in body, lookups `/api/lookups/{camelPlural}`.
- Key on the real PK (some tables have a non-PK identity `pkid`); string and user-entered (non-IDENTITY) PKs are typed on create, locked on edit; IDENTITY PKs come back via `SCOPE_IDENTITY()`.
- Referenced rows (FKs don't cascade): list/detail show child counts; DELETE returns 409 while any count > 0.
- Never link to features not built yet: defer child link buttons / n-n to when the other side exists, note it in the spec.
- Tables used as FK targets get a lookup endpoint (`{ pkid, label }[]`).
- n-n writes: delete-then-reinsert in one transaction. Only for pure junctions (two FKs, nothing else); a link table with its own columns (e.g. `PartnerCourseGroup`: DisplayOrder, Description) is a child entity, never a multiselect.
- Every feature gets backend tests (fake repo + `CmsApiFactory`) and frontend specs; give `p-table` a `structuredClone` of fixtures.
- Sidebar entries go in `navGroups` in `app.ts`, labelled `中文 English`.
