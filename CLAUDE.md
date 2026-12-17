# CMS

Angular 20 + PrimeNG UI · .NET 9 Web API (Dapper) · SQL Server `CMS` on `.\SQLEXPRESS`.
Schema `database\*.sql` is the source of truth; every feature follows `spec\code-gen.convention.md`.

## Read when needed
- [docs/conventions-api.md](docs/conventions-api.md) — before touching `CMS.API` / `CMS.API.Tests` (SQL, keys, n-n, delete guard, lookups, tests)
- [docs/conventions-ui.md](docs/conventions-ui.md) — before touching `CMS.NG` (list / form / detail patterns, dates, specs)
- [docs/auth.md](docs/auth.md) — login / JWT, My Profile, passwords, `AppUser`, role gating (API + UI)
- [docs/setup-notes.md](docs/setup-notes.md) — folder layout, worktree setup, why versions are pinned, new-feature checklist

## Commands (from `src\`; PowerShell 5.1: no `&&`, use `;`)
- API `dotnet run --project CMS.API` (:5000, /swagger) · tests `dotnet test CMS.API.Tests`
- UI `cd CMS.NG; ng serve` (:4200) · tests `ng test --watch=false --browsers=ChromeHeadless`
- DB `sqlcmd -S ".\SQLEXPRESS" -E -C -d CMS -Q "..."`
- `dotnet` missing → prepend `C:\Program Files\dotnet` to PATH. Running API locks its DLLs → build/test with `--artifacts-path <temp>`; restart the API to load new endpoints.
- Shell: `gh` / `jq` go through the Bash tool (PowerShell mangles their quoting) · no `<` redirection in PowerShell · no Python · hook commands in `settings.json` use forward slashes (bash strips backslashes).

## Pinned — don't upgrade
Microsoft.Data.SqlClient 6.1.x · Swashbuckle 7.2.0 · primeng 20 + @primeuix/themes 1.2.x · @angular/animations + cdk v20 · pdfmake 0.3.16 (exact) + `public/fonts/NotoSansTC-Regular-v1.otf` (SHA-256 `5bab0cb3c1cf89dde07c4a95a4054b195afbcfe784d69d75c340780712237537`; replacing it means a new `-vN` file name)

## Hard rules
- Dapper only, parameterized SQL; `RTRIM()` nchar columns; escape LIKE input.
- Key on the real PK, not a non-PK identity `pkid`; string / user-entered PKs are locked on edit.
- FKs don't cascade: show child counts; DELETE returns 409 while referenced.
- n-n (delete-then-reinsert, one transaction) only for pure junctions; a link table with its own data columns is a child entity.
- Never link to features that don't exist yet.
- Password hashes never leave the API.
- JWT is global: only `AuthController.Login` and the API-key-gated `TokenReportController.Submit` are `[AllowAnonymous]` ([ADR 0001](docs/adr/0001-token-report-anonymous-endpoint-and-audit-exemption.md)); UI routes go behind `authGuard`.
- Every feature gets backend tests (fake repo + `CmsApiFactory`) and frontend specs.
- Sidebar entries are `MenuItem` rows appended to the idempotent seed in `database\menu.sql` (LabelZh + LabelEn, rendered `中文 English`), never hard-coded in `app.ts`; Admin sees every item, other roles need `MenuItemRole` grants.

## Cross-Cutting Conventions (every new feature)
Row audit + error handling: [CODING_STANDARDS.md](CODING_STANDARDS.md) — before writing a repository, controller, or detail / form page.

## Agent skills

### Issue tracker

GitHub Issues on `ktghc914/cms-1215`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), plus `spec` for spec tickets. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `docs/adr/`. See `docs/agents/domain.md`.

## Code quality (SonarQube)
- Server `http://sonarqube-aicc.westus2.cloudapp.azure.com:9000/` · project key `ktghc914-cms-1215` · [dashboard](http://sonarqube-aicc.westus2.cloudapp.azure.com:9000/dashboard?id=ktghc914-cms-1215)
- **Standing target:** every feature branch keeps Overall Code at **A / A / A / A** (Security, Reliability, Maintainability, Security Review) with **100 % hotspots reviewed**. New findings are fixed, never suppressed.
- Re-scan from `c:\dev\cms` with the analysis token in `$env:SONAR_TOKEN` (never write it into a file, commit or PR; the repo is public):
  ```powershell
  dotnet sonarscanner begin /k:"ktghc914-cms-1215" /n:"ktghc914-cms-1215" /d:sonar.host.url="http://sonarqube-aicc.westus2.cloudapp.azure.com:9000" /d:sonar.token="$env:SONAR_TOKEN" /d:sonar.projectBaseDir="c:\dev\cms" /d:sonar.projectDescription="ktghc914-cms-1215" /d:sonar.exclusions="**/node_modules/**,**/dist/**,**/.angular/**,**/bin/**,**/obj/**"
  dotnet build src\CMS.slnx --no-incremental
  dotnet sonarscanner end /d:sonar.token="$env:SONAR_TOKEN"
  ```
  Run it in PowerShell (the Bash tool mangles the path); the API must be stopped so the build doesn't hit locked DLLs. Rules distilled from past findings: [conventions-api.md](docs/conventions-api.md#code-quality-sonarqube--s6964-s2068-cs86028604) · [conventions-ui.md](docs/conventions-ui.md#code-quality-sonarqube--table-scope-s9383-s2871-s6853)

## gstack
- Use the `/browse` skill from gstack for all web browsing. Never use `mcp__claude-in-chrome__*` tools.
