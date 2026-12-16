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
- **Link table with its own data** (e.g. `PartnerCourseGroup`: DisplayOrder, Description; `CourseFAQ`, `CourseRelatedLink`, `HotCourse`)
  → child entity: count only, never a multiselect, never delete-then-reinsert.
- **Delete guard:** FKs don't cascade, so the controller checks child counts and returns **409** while any is > 0.
- Don't add link buttons / n-n to a feature whose other side isn't built; note the deferral in the spec and add it when that feature lands.

## Routes & status codes
- `/api/{camelPlural}` (e.g. `/api/appRoles`), `POST .../query` for filtered search, `PUT` with the key in the body.
- Every FK / n-n target gets `GET /api/lookups/{camelPlural}` returning a slim `{ pkid, label }[]` (only the lookup is needed, not full CRUD).
- 201 + Location on create, 409 on duplicate key or delete-while-referenced, 204 on update/delete, 404 when missing, 400 from `[ApiController]` validation.
- CORS allows any loopback origin. Connection string `ConnectionStrings:CMS` in `appsettings.json`.
- `public partial class Program;` at the bottom of `Program.cs` is needed by the tests.

## Users & passwords
- `PasswordHash` is never in a request or response model, nor in any Angular file.
- On create: default password = `JSON_VALUE(configValue, '$.defaultPassword')` from `SysConfig` `appConfig`
  (`SysConfigRepository`; never read, return or log the rest of `configValue` — it holds `symmetricSecurityKey`).
- Hash = **SHA-256 over UTF-8, lowercase hex** (`Security/PasswordHasher.Sha256Hex`); must match the existing admin row.
- `PasswordUpdatedTime` stays NULL on create; updates never touch the hash.

## Tests
- One `{Table}sApiTests` class per controller using `CmsApiFactory` + an in-memory `Fake{Table}Repository` (register it in `CmsApiFactory`). No DB needed.
- Cover list/filter, get (found + 404), create (incl. duplicate + validation), update, delete (incl. 409 while referenced), lookups.

## Login / JWT
- `POST /api/Auth/login` `{ userId, password }` → `{ userId, userName, accessToken }`. `AuthRepository` checks
  UserId (exact, `COLLATE Latin1_General_BIN2`), `IsActive = 1` and the hash **in SQL**; the hash is never read back.
- Every failure is the same generic 401 `Invalid credentials.`; a missing / < 32-byte signing key is a 500.
- HS256, key = `JSON_VALUE(configValue, '$.symmetricSecurityKey')` read per request (`SysConfigRepository`; never return or log it).
- Claims: `sub` = UserId, `name` = UserName, one `role` per AppUserRole.RoleId, `jti`; `exp` = `iat` + 24 h (`JwtTokenService`).
- **Validation** (`Security/JwtBearerSetup.cs`): `MapControllers().RequireAuthorization()` makes every controller need a
  Bearer token; only `AuthController.Login` is `[AllowAnonymous]` (on the action, not the class; tests assert nothing else is). HS256 only, lifetime checked,
  no iss/aud; `MapInboundClaims = false`, `RoleClaimType = "role"`, `NameClaimType = "name"`. The signing key is read
  from SysConfig per request (only when a Bearer header is present), so a rotated key invalidates old tokens at once;
  a missing / short key gives 401. `UseCors` stays before `UseAuthentication` so preflights and 401s carry CORS headers.
- **Tests:** `CmsApiFactory.CreateClient()` clients carry a valid token for an Admin test user; use
  `CreateAnonymousClient()` for 401 / anonymous cases (`AuthorizationApiTests`).
- **My Profile:** `GET` / `PUT /api/Auth/profile` (authenticated) act on the token's `sub` only. The PUT body is
  `ProfileUpdateRequest { userName }` — no UserId / roles property, so those JSON fields are ignored; UserName is
  required (whitespace = empty), trimmed, max 200 after trimming. Returns `{ userId, userName, roleIds }` (200; 404 if the user is gone).
  The token is not reissued, so its `name` claim stays stale until the next login (the UI uses the stored profile).
- **Change password:** `POST /api/Auth/change-password` `{ currentPassword, newPassword, confirmNewPassword }` for the
  token's `sub`. Order: complexity (`Security/PasswordPolicy`: ≥ 8 chars and 3 of 4 classes upper / lower / digit /
  ASCII-punctuation symbol) → new == confirm (ordinal) → one `UPDATE … WHERE PasswordHash = @CurrentHash` that sets the
  new hash + `PasswordUpdatedTime` (local now via `TimeProvider`). 204 on success; every failure is a **400** (never 401,
  which would sign the UI out) whose `title` and `errors[field]` carry the bilingual reason. Passwords are not trimmed.
- **Reset password (Admin):** `POST /api/Auth/reset-password` `{ userId }`, `[Authorize(Roles = "Admin")]` on the action
  (non-Admin → **403**, no token → 401). Reads `defaultPassword` from SysConfig per request (missing → 500), one
  `UPDATE` sets `SHA256(default)` + `PasswordUpdatedTime` (local now) for the exact UserId (BIN2). 204 / 404; no body.
