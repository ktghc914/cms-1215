# CMS — Setup notes

Layout, tooling and the new-feature checklist. Conventions: [conventions-api.md](conventions-api.md), [conventions-ui.md](conventions-ui.md).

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
    Security\             PasswordHasher
    Data\                 IDbConnectionFactory, DateOnly/TimeOnly Dapper type handlers
  CMS.API.Tests\          xUnit endpoint tests (WebApplicationFactory + in-memory fake repos, no DB needed)
  CMS.NG\                 Angular 20 app (standalone components, Karma + Jasmine)
    src\app\
      app.ts / app.html   Shell layout + sidebar nav (navGroups in app.ts)
      app.routes.ts       Lazy routes
      core\               LookupService, httpErrorMessage, date.util
      features\{table-plural}\
    src\environments\     apiBaseUrl; imported as '@env/environment' (tsconfig paths)
```

## Commands (from `src\`)

| Task | Command |
|------|---------|
| Run API (http://localhost:5000, Swagger at `/swagger`) | `dotnet run --project CMS.API` |
| Build API | `dotnet build CMS.API` |
| Backend tests | `dotnet test CMS.API.Tests` |
| Run frontend (http://localhost:4200) | `cd CMS.NG; ng serve` |
| Build frontend | `cd CMS.NG; ng build` |
| Frontend tests | `cd CMS.NG; ng test --watch=false` (add `--browsers=ChromeHeadless` for no window) |

`sqlcmd` needs `-C` (trusts the local cert). Set `NG_CLI_ANALYTICS=false` when starting `ng serve` unattended, or it can hang on the analytics prompt.

## Why versions are pinned

- **Microsoft.Data.SqlClient 6.1.x** — 8.0.0 throws `PlatformNotSupportedException` at runtime here.
- **Swashbuckle.AspNetCore 7.2.0** — required by the course spec.
- **primeng 20.x + @primeuix/themes 1.2.x** — themes 2.x/3.x pull a different `@primeuix/styled` and break PrimeNG 20.
- `@angular/animations` and `@angular/cdk` must stay on Angular 20 (PrimeNG peers).
- Theme: PrimeNG Aura preset (emerald primary), dark mode off, zh-TW labels in `app.config.ts`.

## Adding a new feature (checklist)

1. `/clear`, then `/crud TABLE=… SUB_SYSTEM=… MENU_GROUP="中文 English"`. Before running, read the table in `database\*.sql`:
   PK type, nullable FKs, `date` / `nchar` / long-text columns, and which link tables are pure junctions vs child entities — put anything non-obvious as rule lines under the command.
2. Review the spec in `spec\{sub-system}\{Table}.md`, then build.
3. Backend: Models → Repository + interface → Controller → register in `Program.cs` → lookup if it is an FK / n-n target.
4. Frontend: model + service → list / detail / form → routes → sidebar entry.
5. Run `dotnet test` and `ng test`, restart the API, verify CRUD in the browser against the real DB, then commit.
