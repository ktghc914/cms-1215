# CMS — Setup notes & full conventions

Detailed reference moved out of `CLAUDE.md` (kept lean to save context tokens). Read this before adding a feature.

Angular 20 + PrimeNG frontend, .NET 9 Web API (Dapper) backend, over an existing SQL Server database `CMS`.
The schema is the source of truth: features are generated from `database\*.sql` following `spec\code-gen.convention.md`.

## Layout

```
database\                 Schema scripts (read-only reference; DB already exists): auth, admin, course, promotion
spec\
  code-gen.convention.md  Code-generation rules — READ BEFORE ADDING ANY FEATURE
  feature-spec.template.md, sample*.spec.md   Feature spec template + examples
  ui-sample-*.png         UI style reference (list / view / edit / add) — style only, not content
src\
  CMS.slnx                Solution (API + tests). Keep it here, not inside CMS.API\
  CMS.API\                .NET 9 Web API
    Controllers\          {Table}sController, LookupsController
    Models\               {Table}.cs (response), {Table}Request.cs (write), {Table}Query.cs (search), *Lookup.cs
    Repositories\         I{Table}Repository + {Table}Repository (Dapper), LookupRepository
    Data\                 IDbConnectionFactory, DateOnly/TimeOnly Dapper type handlers
  CMS.API.Tests\          xUnit endpoint tests (WebApplicationFactory + in-memory fake repos, no DB needed)
  CMS.NG\                 Angular 20 app (standalone components, Karma + Jasmine)
    src\app\
      app.ts / app.html   Shell layout + sidebar nav (navGroups in app.ts)
      app.routes.ts       Lazy routes: /{table-plural}, /new, /:id, /:id/edit
      core\               LookupService (+ label helpers), httpErrorMessage
      features\{table-plural}\
        {table}.model.ts, {table}.service.ts (+ .spec.ts), testing.ts (spec fixtures)
        {table}-list\, {table}-detail\, {table}-form\
    src\environments\     apiBaseUrl; imported as '@env/environment' (tsconfig paths)
```

## Commands

Windows PowerShell 5.1 is the default shell: it has **no `&&`** — chain with `;`.
If `dotnet` is not found, prepend `C:\Program Files\dotnet` to PATH.

| Task | Command (from `src\`) |
|------|-----------------------|
| Run API (http://localhost:5000, Swagger at `/swagger`) | `dotnet run --project CMS.API` |
| Build API | `dotnet build CMS.API` |
| Backend tests | `dotnet test CMS.API.Tests` |
| Run frontend (http://localhost:4200) | `cd CMS.NG; ng serve` |
| Build frontend | `cd CMS.NG; ng build` |
| Frontend tests | `cd CMS.NG; ng test --watch=false` (add `--browsers=ChromeHeadless` for no window) |

Query the DB: `sqlcmd -S ".\SQLEXPRESS" -E -C -d CMS -Q "..."` (`-C` is required: trusts the local cert).

## Stack & pinned versions (don't "upgrade" these blindly)

- **Microsoft.Data.SqlClient 6.1.x** — 8.0.0 throws `PlatformNotSupportedException` at runtime here.
- **Swashbuckle.AspNetCore 7.2.0** (required by the course spec).
- **primeng 20.x + @primeuix/themes 1.2.x** — themes 2.x/3.x pull a different `@primeuix/styled` and break PrimeNG 20.
- `@angular/animations` and `@angular/cdk` must stay on Angular 20 (PrimeNG peers).
- Theme: PrimeNG Aura preset (emerald primary), dark mode off, zh-TW labels in `app.config.ts`.

## Backend conventions

- **Dapper only, no EF.** SQL lives in the repository; always parameterized. Escape `LIKE` input (`EscapeLike`).
- `nchar` columns: `RTRIM()` in every SELECT. `date` → `DateOnly`, `time` → `TimeOnly` (handlers registered in `Program.cs`).
- Response model carries nav objects for FKs and **subquery counts** for n-n (e.g. `AppRole.UserCount`).
  Single-record reads also load the n-n list with a **separate query on the same connection**.
- Write DTO carries FK keys only; n-n as a list of keys (`List<int>`, or `List<string>` when the FK is a string, as with `UserIds`).
- n-n update = **delete-then-reinsert** inside one transaction. Deleting a parent also removes its join rows in the same transaction.
- Routes: `/api/{camelPlural}` (e.g. `/api/appRoles`), `POST .../query` for filtered search, `PUT` with the key in the body,
  `GET /api/lookups/{camelPlural}` for slim FK/n-n pick lists.
- **String PKs** (e.g. `AppRole.RoleId`, `AppUser.UserId`): route `{id}` with no `:int`; the PK is immutable on update.
  Note several tables also have an identity `pkid` that is *not* the PK — key on the real PK.
- Status codes: 201 + Location on create, 409 on duplicate key, 204 on update/delete, 404 when missing, 400 from `[ApiController]` validation.
- CORS allows any loopback origin. Connection string `ConnectionStrings:CMS` in `appsettings.json`.
- `public partial class Program;` at the bottom of `Program.cs` is needed by the tests.

## Frontend conventions

- Standalone components, `inject()`, signals for async state; routes bound with `withComponentInputBinding()` (`id = input<string>()`).
- No dev-server proxy: services build URLs from `environment.apiBaseUrl`. String keys go through `encodeURIComponent`.
- **List page:** header card (title + subtitle, 搜尋條件 + 新增 buttons), `p-table` with top paginator
  (`{first}–{last} 筆，共 {totalRecords} 筆`, 20 rows default), sortable columns, view/edit/delete row actions,
  delete via `ConfirmationService`. Filters in a right `p-drawer`.
  Session storage keys: `{table}-list-filters`, `{table}-list-sort`, `{table}-list-page`.
- `p-select` in the drawer: `appendTo="body"`, options from a `{ pkid, label }[]` getter, `[filter]` at 10+ options,
  `[virtualScroll]="true" [virtualScrollItemSize]="43"` at 100+ (same for `p-multiselect`).
- **Form page:** one component for add + edit (`isEdit` from route id), Reactive Forms, `forkJoin` lookups (+ record in edit) on init,
  PK control disabled in edit, trim strings and send `null` for empty optional text.
  n-n uses `p-multiselect display="chip" [maxSelectedLabels]="9999"`, chips wrapped via `::ng-deep`.
  `p-datepicker`: ISO string ↔ `Date` on load/save; `[timeOnly]="true"` for `time` columns.
- **Detail page:** read-only `dl` of fields in `.card` sections, n-n shown as `p-chip`s; 返回 / 編輯 header actions.
- Shared page styles (`.page-header`, `.card`, `.field`, `.view-field`, `.required`) live in `src\styles.scss` — reuse them.
- Feedback via the global `p-toast` (`MessageService`); format API errors with `httpErrorMessage()`.
- Sidebar: add new entries to `navGroups` in `app.ts`, labelled `中文 English` (e.g. `角色 AppRole` under `系統管理 Admin`).

## Testing

- Every feature gets tests on both sides.
  - Backend: one `{Table}sApiTests` class per controller using `CmsApiFactory` and a `Fake{Table}Repository`.
    Cover list/filter, view, add (incl. duplicate + validation), edit, delete, and 404s.
  - Frontend: service spec with `HttpTestingController`, and component specs with spy services plus `providePrimeNG()` and `provideNoopAnimations()`.
- **PrimeNG `p-table` sorts its `[value]` array in place.** In specs, hand the table a copy (`structuredClone(FIXTURE)`), or shared fixtures get reordered across tests.

## Adding a new feature (checklist)

1. Read the table(s) in `database\*.sql` and `spec\code-gen.convention.md`; check FK / n-n relations and PK type.
2. Backend: Models (3 files) → Repository + interface → Controller → register in `Program.cs` → lookups if it is an FK target.
3. Frontend: model + service → list / detail / form → routes → sidebar entry.
4. Tests on both sides, then run `dotnet test` and `ng test --watch=false`; verify in the browser against the real DB.
