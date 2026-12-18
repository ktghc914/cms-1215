# Backend conventions (CMS.API, CMS.API.Tests)

Read before changing the API or its tests. Core rules are in `CLAUDE.md`; this is the detail.

## Data access
- **Dapper only, no EF.** SQL lives in the repository, always parameterized. Escape `LIKE` input (`EscapeLike`).
- `nchar` columns: `RTRIM()` in every SELECT (e.g. `Certification.Title`).
- `date` → `DateOnly`, `time` → `TimeOnly`; Dapper type handlers are registered in `Program.cs`.
- List queries select only list columns; long text (`nvarchar(max)` / 4000) is loaded by get-by-id only (see `CourseRepository` `ListSelect` / `DetailSelect`).

## Keys
- Key on the real PK. Several tables also have an identity `pkid` that is *not* the PK (`AppRole`, `AppUser`).
- **String PKs** (`AppRole.RoleId`, `AppUser.UserId`): route `{id}` without `:int`; immutable on update.
- **User-entered numeric PKs** (`PublishStatus.pkid`, tinyint): supplied on create (409 if taken), immutable on update.
- **IDENTITY PKs**: ignore the key on create, return it via `SELECT CAST(SCOPE_IDENTITY() AS <type>)`.

## Models
- `{Table}.cs` response: nav objects for FKs (multi-map JOINs; `LEFT JOIN` for nullable FKs), subquery **counts** for children and n-n.
- `{Table}Request.cs` write DTO: FK keys only; n-n as a key list (`List<int>`, or `List<string>` for string FKs such as `UserIds`).
- `{Table}Query.cs` search: keyword LIKE over string columns, FK filters, bool toggles, date ranges.
- Single-record reads load n-n lists with a separate query on the same connection.

## Relations
- **Pure junction** = the two FKs only (a surrogate identity `pkid` is fine, e.g. `AppUserRole`) → n-n multiselect,
  delete-then-reinsert in one transaction. Deleting the parent removes its junction rows in the same transaction.
  Exception: `MenuItem` delete returns **409** while `MenuItemRole` grants exist (spec story 39); `AppRole` delete still removes them.
- **Link table with its own data** (e.g. `PartnerCourseGroup`: DisplayOrder, Description; `CourseFAQ`, `CourseRelatedLink`, `HotCourse`)
  → child entity: count only, never a multiselect, never delete-then-reinsert.
- **Delete guard:** FKs don't cascade, so the controller checks child counts and returns **409** while any is > 0.
  A change that races the check is caught in the repository (only SqlException 547 / 2601 / 2627) and returned as a
  `WriteStatus` the controller maps to the same 409 (`MenuGroupRepository`, `MenuItemRepository`).
- Don't add link buttons / n-n to a feature whose other side isn't built; note the deferral in the spec and add it when that feature lands.

## Routes & status codes
- `/api/{camelPlural}` (e.g. `/api/appRoles`), `POST .../query` for filtered search, `PUT` with the key in the body.
  Non-CRUD exceptions: `GET /api/menu/mine` (the caller's menu; `MenuController`, tests in `MenuApiTests`) and
  `GET` / `PUT /api/menuAuthorization/{roleId}` (one role's grant set, PUT replaces it; Admin only, `MenuAuthorizationApiTests`).
  `GET /api/TokenReport/daily` and `/filters` (Admin-only token usage report; `TokenReportQueryApiTests`).
- Every FK / n-n target gets `GET /api/lookups/{camelPlural}` returning a slim `{ pkid, label }[]` (only the lookup is needed, not full CRUD).
- 201 + Location on create, 409 on duplicate key or delete-while-referenced, 204 on update/delete, 404 when missing, 400 from `[ApiController]` validation.
- **Unhandled exceptions:** `Errors/UnhandledExceptionHandler` (`app.UseExceptionHandler`, outermost) logs the full exception and returns one
  500 ProblemDetails `{ status, title: GenericTitle, traceId }` — never the message, stack trace or SQL. Don't catch-and-wrap in
  controllers; deliberate errors stay explicit (`Problem(...)`, 400 / 404 / 409). Tests: `ExceptionHandlingApiTests`.
- CORS allows any loopback origin. Connection string `ConnectionStrings:CMS` in `appsettings.json`.
- `public partial class Program;` at the bottom of `Program.cs` is needed by the tests.

## Tests
- One `{Table}sApiTests` class per controller using `CmsApiFactory` + an in-memory `Fake{Table}Repository` (register it in `CmsApiFactory`). No DB needed.
- Cover list/filter, get (found + 404), create (incl. duplicate + validation), update, delete (incl. 409 while referenced), lookups.

## Auth
- Every controller needs a Bearer token (`MapControllers().RequireAuthorization()`); only `AuthController.Login` and `TokenReportController.Submit` (API key, [ADR 0001](adr/0001-token-report-anonymous-endpoint-and-audit-exemption.md)) are `[AllowAnonymous]`.
- Role-restricted actions: `[Authorize(Roles = "Admin")]` on the action (403 for other roles).
- Tests: `CmsApiFactory.CreateClient()` carries a valid Admin token; `CreateAnonymousClient()` for 401 cases.
- Login, JWT, profile and password details: [auth.md](auth.md).
- Restricted (default-password) tokens are refused on every action except those marked `[AllowRestrictedToken]` (today only `change-password`); a new endpoint needs no rule. See the "Forced password change" section of [auth.md](auth.md) and [ADR 0002](adr/0002-restricted-token-global-authorization-policy.md).

## Code quality (SonarQube — S6964, S2068, CS8602/8604)
- Request DTO value-type properties (`int`, `short`, `bool`…) are nullable (`int?`, coalesced with `?? 0` / `?? false` before use or before Dapper binds the DTO) or `[Required] T?`; a plain `int Pkid { get; set; }` lets an omitted field silently become 0.
- Don't put `password` / `secret` / `token` in an identifier or string constant that isn't a credential (S2068 fires on the name); pick a neutral one, e.g. `RestrictedTokenClaim`.
- Tests assert `Assert.NotNull(x)` before dereferencing a deserialized result instead of `x!` inside a lambda argument.
- `Program.cs` ends with `await app.RunAsync()`, not `app.Run()`.

## Response headers and exposure
- `Security/SecurityHeadersMiddleware` (first in the pipeline) adds `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer` to every response, plus `Cache-Control: no-store` and a deny-all CSP under `/api`.
- Kestrel does not send a `Server` header. Swagger (`/swagger`) is served in the Development environment only.
- `ResponseHeadersApiTests` pins all of this.

## Transport security

Outside the Development environment the API sends `Strict-Transport-Security` on HTTPS responses and redirects plain-HTTP requests to HTTPS. HSTS skips localhost, and the redirect only applies once the host has an HTTPS endpoint configured; local development stays on plain `http://localhost:5000`. TLS itself (certificate, HTTPS binding or a terminating proxy) is configured by the deployment, not in code.

## Token report intake limits

The anonymous `POST /api/TokenReport` accepts at most 50 models per report and at most 1,000,000,000,000 tokens per counter, so a single report cannot overflow the daily sums. Repeated wrong `X-Api-Key` values from one address are refused with 429 and `Retry-After` for a while (same in-memory counter as sign-in, kept separate from it); a correct key below the limit keeps working, and a success clears the count.
