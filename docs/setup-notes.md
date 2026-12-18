# CMS — Setup notes

Layout, tooling and the new-feature checklist. Conventions: [conventions-api.md](conventions-api.md), [conventions-ui.md](conventions-ui.md), [auth.md](auth.md).

## Layout

```
database\                 Schema scripts (read-only reference; DB already exists): auth, admin, course, promotion
spec\
  code-gen.convention.md  Code-generation rules — READ BEFORE ADDING ANY FEATURE
  feature-spec.template.md, sample*.spec.md   Feature spec template + examples
  {sub-system}\{Table}.md Generated feature specs (/crud)
  ui-sample-*.png         UI style reference (list / view / edit / add) — style only, not content
.claude\skills\crud\      /crud skill: spec from schema, then full-stack scaffold
src\
  CMS.slnx                Solution (API + tests). Keep it here, not inside CMS.API\
  CMS.API\                .NET 9 Web API
    Controllers\          {Table}sController, LookupsController
    Models\               {Table}.cs (response), {Table}Request.cs (write), {Table}Query.cs (search), *Lookup.cs
    Repositories\         I{Table}Repository + {Table}Repository (Dapper), LookupRepository, SysConfigRepository
    Menus\                MenuVisibility (pure rules: raw menu + roles -> one user's menu)
    Security\             PasswordHasher, PasswordPolicy, JwtBearerSetup, JwtTokenService
    Data\                 IDbConnectionFactory, DateOnly/TimeOnly Dapper type handlers
  CMS.API.Tests\          xUnit endpoint tests (WebApplicationFactory + in-memory fake repos, no DB needed)
  CMS.NG\                 Angular 20 app (standalone components, Karma + Jasmine)
    src\app\
      app.ts / app.html   Shell layout; sidebar + breadcrumb from core/menu/MenuService
      app.routes.ts       Lazy routes
      core\               LookupService, httpErrorMessage, date.util; auth\ (login, guard, interceptor, profile); menu\ (MenuService)
      features\{table-plural}\
    src\environments\     apiBaseUrl; imported as '@env/environment' (tsconfig paths)
```

## Commands
Run / test commands are in `CLAUDE.md`. Also: `dotnet build CMS.API`, `cd CMS.NG; ng build`.
`sqlcmd` needs `-C` (trusts the local cert). Set `NG_CLI_ANALYTICS=false` when starting `ng serve` unattended, or it can hang on the analytics prompt.

## Worktrees
Run `powershell -File scripts\setup-worktree.ps1 -Path <worktree>` (it runs `npm ci` in `src\CMS.NG`). `appsettings*.json` are tracked, so the worktree already has them from checkout; leave them as checked out.
Verify with `dotnet test` and `ng test` only; the main checkout owns ports 5000 / 4200, so `ng serve` and `dotnet run` stay there.

## Why versions are pinned

- **Microsoft.Data.SqlClient 6.1.x** — 8.0.0 throws `PlatformNotSupportedException` at runtime here.
- **Swashbuckle.AspNetCore 7.2.0** — required by the course spec.
- **primeng 20.x + @primeuix/themes 1.2.x** — themes 2.x/3.x pull a different `@primeuix/styled` and break PrimeNG 20.
- `@angular/animations` and `@angular/cdk` must stay on Angular 20 (PrimeNG peers).
- **pdfmake 0.3.16 (exact)** — the course flyer export was built and verified on this version; it is lazy-loaded, so keep it out of static imports (see [conventions-ui.md](conventions-ui.md#pdf-export-course-flyer-featurescoursescourse-pdf)).
- **`public/fonts/NotoSansTC-Regular-v1.otf`** — pinned by SHA-256 (in `CLAUDE.md`); a replacement gets a new `-vN` file name so browsers never serve the old font from cache.
- Theme: PrimeNG Aura preset (emerald primary), dark mode off, zh-TW labels in `app.config.ts`.

## Adding a new feature (checklist)

1. `/clear`, then `/crud TABLE=… SUB_SYSTEM=… MENU_GROUP="中文 English"`. Before running, read the table in `database\*.sql`:
   PK type, nullable FKs, `date` / `nchar` / long-text columns, and which link tables are pure junctions vs child entities — put anything non-obvious as rule lines under the command.
2. Review the spec in `spec\{sub-system}\{Table}.md`, then build.
3. Backend: Models → Repository + interface → Controller → register in `Program.cs` → lookup if it is an FK / n-n target.
4. Frontend: model + service → list / detail / form → routes → sidebar entry (MenuItem row in `database\menu.sql`, run with `-f 65001`).
5. Run `dotnet test` and `ng test`, restart the API, verify CRUD in the browser against the real DB, then commit.
