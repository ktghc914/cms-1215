# CMS

Angular 20 + PrimeNG UI · .NET 9 Web API (Dapper) · SQL Server `CMS` on `.\SQLEXPRESS`.
Schema `database\*.sql` is the source of truth; every feature follows `spec\code-gen.convention.md`.

## Read when needed
- [docs/conventions-api.md](docs/conventions-api.md) — before touching `CMS.API` / `CMS.API.Tests`
- [docs/conventions-ui.md](docs/conventions-ui.md) — before touching `CMS.NG`
- [docs/auth.md](docs/auth.md) — login / JWT, My Profile, passwords, `AppUser`, role gating
- [docs/setup-notes.md](docs/setup-notes.md) — folder layout, worktrees, pinned-version rationale, new-feature checklist
- [docs/code-quality.md](docs/code-quality.md) — SonarQube scan + A/A/A/A target (before finishing a feature branch)
- [CODING_STANDARDS.md](CODING_STANDARDS.md) — row audit + error handling, before writing a repository, controller, or detail / form page
- Issues: GitHub `ktghc914/cms-1215` via `gh` ([docs/agents/issue-tracker.md](docs/agents/issue-tracker.md), [triage-labels.md](docs/agents/triage-labels.md)) · domain docs: [docs/agents/domain.md](docs/agents/domain.md), `docs/adr/`

## Commands (from `src\`; PowerShell 5.1: no `&&`, use `;`)
- API `dotnet run --project CMS.API` (:5000, /swagger) · tests `dotnet test CMS.API.Tests`
- UI `cd CMS.NG; ng serve` (:4200) · tests `ng test --watch=false --browsers=ChromeHeadless`
- DB `sqlcmd -S ".\SQLEXPRESS" -E -C -d CMS -Q "..."`
- `dotnet` missing → prepend `C:\Program Files\dotnet` to PATH. Running API locks its DLLs → build/test with `--artifacts-path <temp>`; restart the API to load new endpoints.
- `gh` / `jq` go through Bash (PowerShell mangles quoting) · no `<` redirection in PowerShell · no Python · hook commands in `settings.json` use forward slashes.

## Pinned — don't upgrade
Microsoft.Data.SqlClient 6.1.x · Swashbuckle 7.2.0 · primeng 20 + @primeuix/themes 1.2.x · @angular/animations + cdk v20 · pdfmake 0.3.16 (exact) + `public/fonts/NotoSansTC-Regular-v1.otf` (SHA-256 `5bab0cb3c1cf89dde07c4a95a4054b195afbcfe784d69d75c340780712237537`; replacing it means a new `-vN` file name)

## Hard rules
- Dapper only, parameterized SQL; `RTRIM()` nchar columns; escape LIKE input.
- Key on the real PK, not a non-PK identity `pkid`; string / user-entered PKs locked on edit.
- FKs don't cascade: show child counts; DELETE returns 409 while referenced.
- n-n (delete-then-reinsert, one transaction) only for pure junctions; a link table with its own data columns is a child entity.
- Never link to features that don't exist yet.
- Password hashes never leave the API.
- JWT is global: only `AuthController.Login` and API-key-gated `TokenReportController.Submit` are `[AllowAnonymous]` ([ADR 0001](docs/adr/0001-token-report-anonymous-endpoint-and-audit-exemption.md)); UI routes go behind `authGuard`.
- Every feature gets backend tests (fake repo + `CmsApiFactory`) and frontend specs.
- Sidebar entries are `MenuItem` rows appended to the idempotent seed in `database\menu.sql` (LabelZh + LabelEn, rendered `中文 English`), never hard-coded in `app.ts`; Admin sees all, other roles need `MenuItemRole` grants.

## Tools
- Web browsing: use gstack `/browse`; never `mcp__claude-in-chrome__*`.
- Public repo: never put passwords, tokens or vulnerability details in code, commits, PRs or docs; keep audit reports local and defer security findings with neutral wording. Sonar token lives only in `$env:SONAR_TOKEN`.
- `/qa` commits its fixes on the current branch; run a whole-app QA on a separate branch, not on a feature branch.
