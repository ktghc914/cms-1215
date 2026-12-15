# CMS

Angular 20 + PrimeNG UI, .NET 9 Web API (Dapper), SQL Server `CMS` on `.\SQLEXPRESS`.
Schema `database\*.sql` is the source of truth; follow `spec\code-gen.convention.md` for every feature.
Layout, full conventions, testing notes, new-feature checklist: [docs/setup-notes.md](docs/setup-notes.md).

## Commands (from `src\`; PowerShell 5.1 has no `&&`, use `;`)
- API: `dotnet run --project CMS.API` (:5000, /swagger); tests: `dotnet test CMS.API.Tests`
- UI: `cd CMS.NG; ng serve` (:4200); tests: `ng test --watch=false --browsers=ChromeHeadless`
- DB: `sqlcmd -S ".\SQLEXPRESS" -E -C -d CMS -Q "..."`
- `dotnet` not found: prepend `C:\Program Files\dotnet` to PATH

## Pinned, don't upgrade
Microsoft.Data.SqlClient 6.1.x, Swashbuckle 7.2.0, primeng 20 + @primeuix/themes 1.2.x, @angular/animations + cdk v20.

## Must-follow
- Dapper only, parameterized SQL; `RTRIM()` nchar columns; escape LIKE input.
- Routes `/api/{camelPlural}`, `POST .../query`, PUT with key in body, lookups `/api/lookups/{camelPlural}`.
- Key on the real PK (some tables have a non-PK identity `pkid`); string PKs are immutable.
- n-n writes: delete-then-reinsert in one transaction.
- Every feature gets backend tests (fake repo + `CmsApiFactory`) and frontend specs; give `p-table` a `structuredClone` of fixtures.
- Sidebar entries go in `navGroups` in `app.ts`, labelled `中文 English`.
