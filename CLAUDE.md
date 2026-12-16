# CMS

Angular 20 + PrimeNG UI · .NET 9 Web API (Dapper) · SQL Server `CMS` on `.\SQLEXPRESS`.
Schema `database\*.sql` is the source of truth; every feature follows `spec\code-gen.convention.md`.

## Read when needed
- [docs/conventions-api.md](docs/conventions-api.md) — before touching `CMS.API` / `CMS.API.Tests` (SQL, keys, n-n, delete guard, lookups, tests)
- [docs/conventions-ui.md](docs/conventions-ui.md) — before touching `CMS.NG` (list / form / detail patterns, dates, specs)
- [docs/auth.md](docs/auth.md) — login / JWT, My Profile, passwords, `AppUser`, role gating (API + UI)
- [docs/setup-notes.md](docs/setup-notes.md) — folder layout, why versions are pinned, new-feature checklist

## Commands (from `src\`; PowerShell 5.1: no `&&`, use `;`)
- API `dotnet run --project CMS.API` (:5000, /swagger) · tests `dotnet test CMS.API.Tests`
- UI `cd CMS.NG; ng serve` (:4200) · tests `ng test --watch=false --browsers=ChromeHeadless`
- DB `sqlcmd -S ".\SQLEXPRESS" -E -C -d CMS -Q "..."`
- `dotnet` missing → prepend `C:\Program Files\dotnet` to PATH. Running API locks its DLLs → build/test with `--artifacts-path <temp>`; restart the API to load new endpoints.

## Pinned — don't upgrade
Microsoft.Data.SqlClient 6.1.x · Swashbuckle 7.2.0 · primeng 20 + @primeuix/themes 1.2.x · @angular/animations + cdk v20

## Hard rules
- Dapper only, parameterized SQL; `RTRIM()` nchar columns; escape LIKE input.
- Key on the real PK, not a non-PK identity `pkid`; string / user-entered PKs are locked on edit.
- FKs don't cascade: show child counts; DELETE returns 409 while referenced.
- n-n (delete-then-reinsert, one transaction) only for pure junctions; a link table with its own data columns is a child entity.
- Never link to features that don't exist yet.
- Password hashes never leave the API.
- JWT is global: only `AuthController.Login` is `[AllowAnonymous]`; UI routes go behind `authGuard`.
- Every feature gets backend tests (fake repo + `CmsApiFactory`) and frontend specs.
- Sidebar entries are `MenuItem` rows appended to the idempotent seed in `database\menu.sql` (LabelZh + LabelEn, rendered `中文 English`), never hard-coded in `app.ts`; Admin sees every item, other roles need `MenuItemRole` grants.

## Cross-Cutting Conventions (every new feature)
**Row audit (`dbo.RowAudit`)**
- [ ] Repository injects `IRowAuditWriter` (`Auditing/RowAuditWriter.cs`) and calls `LogInsertAsync` / `LogUpdateAsync` / `LogDeleteAsync`
      on the **same connection + transaction** as the change, so a failed change leaves no audit row.
- [ ] Update: load the row first (before), then `LogUpdateAsync(table, before, after, tx)`. Delete: load the row first, then log it.
- [ ] The writer fills the row; don't hand-build it: ActionDesc = first string property (Insert / Delete) or comma-separated changed
      column names (Update; nothing logged if nothing changed) · PrimaryKeyValues = `pkid` as string · UserName = JWT user, else `"system"` ·
      RowAudit's own `pkid` is IDENTITY, never inserted. The entity must expose a `Pkid` property.
      Pure-junction saves use `LogJunctionUpdateAsync` (one Update on the parent row; ActionDesc `MenuItemRole added: A,B; removed: C`).
- [ ] Detail page **and** form page (edit mode only) put `<app-row-audit-badge tableName="{Table}" [pkid]="…" />` in the `.page-header`
      right after the `<h1>`: latest change inline, full trail on click (`GET /api/rowaudit?tableName=&pkid=`). Specs add `provideRowAuditStub()`.

**Exceptions**
- [ ] No per-controller try/catch for unexpected errors: `Errors/UnhandledExceptionHandler` logs full detail server-side and returns a
      generic 500 ProblemDetails (title + traceId; never stack traces or SQL). Deliberate 400 / 401 / 403 / 404 / 409 stay as they are.
- [ ] UI: `authInterceptor` toasts 5xx once (系統錯誤) and sends 401 to Login; pages use `toastHttpError(...)`, which skips 5xx.

## Agent skills

### Issue tracker

GitHub Issues on `ktghc914/cms-1215`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), plus `spec` for spec tickets. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one root `GLOSSARY.md` plus `docs/adr/`. See `docs/agents/domain.md`.
