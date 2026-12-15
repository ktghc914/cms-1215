# Build Spec for AppUser
- database schema: `.\database\auth.sql` (an identical copy of `AppUser` / `AppUserRole` also sits in `admin.sql`)

---

## Summary

`AppUser` is a back-office login account. The key is the user's e-mail (`UserId`). Roles are assigned through the
pure junction `AppUserRole` (n-n with `AppRole`). Passwords are never handled by the UI: a new user gets the
system default password (from `SysConfig`) hashed server-side. 1 row today (`admin@example.com`).

| Item | Detail |
|------|--------|
| Primary Key | `UserId` nvarchar(200) (e-mail, user-entered, immutable). `pkid` int IDENTITY is **not** the PK |
| Foreign Keys | None |
| Required Fields | `UserId`, `UserName`, `IsActive` (default 1), `PasswordHash` (server-generated only) |
| N-N Relationships | `AppUserRole` (UserId ↔ RoleId) → `AppRole` |
| Primary-Foreign Links | N/A as a link (only `AppUserRole`, the n-n junction) |
| Query Filters | keyword (`UserId`, `UserName`), `IsActive` tri-state, `RoleId` (n-n), `PasswordUpdatedTime` date range |
| Default Sort | `pkid DESC` (newest first; no DisplayOrder) |

---

## Localization

### Chinese Table Name

- AppUser: 使用者
- Description: 後台登入帳號

### Chinese Column Names

- pkid: 主代碼
- UserId: 帳號 (Email)
- UserName: 使用者名稱
- IsActive: 啟用
- PasswordHash: 密碼雜湊 (backend only, never displayed)
- PasswordUpdatedTime: 密碼更新時間
- RoleCount (computed): 角色數
- Roles (n-n): 角色

---

## Required Fields

Required (NOT NULL):
- `UserId` — nvarchar(200), must be a valid e-mail; typed on create, locked on edit
- `UserName` — nvarchar(200)
- `IsActive` — bit, DB default 1 (form default `true`)
- `PasswordHash` — nvarchar(800); **set by the server on create only** (see PasswordHash rules)

Optional (nullable):
- `PasswordUpdatedTime` — datetime; left NULL on create, never written by this feature (read-only display)

---

## PasswordHash rules

- `PasswordHash` is never sent to or received from the frontend: it is **not** in `AppUser`, `AppUserRequest`, or
  any Angular model, and no SELECT used by the API reads it.
- **Create:** read `defaultPassword` from `SysConfig` where `configKey = 'appConfig'`. Only that property is read,
  in SQL: `JSON_VALUE(configValue, '$.defaultPassword')` (guarded by `ISJSON`), so `configValue` (which also holds
  `symmetricSecurityKey`) never leaves the database, is never returned and never logged.
  Hash = SHA-256 over the UTF-8 bytes, lowercase hex (64 chars) — verified to match the existing admin row.
  If the default password is missing / not JSON, create fails with **500** "Default password is not configured."
  (no config content in the message).
- **Update:** `PasswordHash` and `PasswordUpdatedTime` are not in the UPDATE statement.
- `PasswordUpdatedTime` stays NULL on create.
- A reset-password endpoint is **not** part of this feature (deferred; see API section).

---

## Foreign Keys

N/A

---

## Foreign-Primary Links

N/A

---

## Primary-Foreign Links

N/A — the only table referencing `AppUser.UserId` is `AppUserRole`, the n-n junction handled below.
Deleting a user removes its `AppUserRole` rows in the same transaction (no 409 for junction rows; this matches
AppRole's delete).

---

## N-N Relationships

`AppUserRole` (`UserId` → AppUser, `RoleId` → AppRole). Its `pkid` is only a surrogate; the PK is
(`UserId`, `RoleId`), so it is a pure junction.

- Related entity: `AppRole`, lookup `GET /api/lookups/appRoles` (**new**) → `{ roleId, roleName }[]` ordered by `RoleName, RoleId`
- **List**: `角色數` count column (`RoleCount` subquery)
- **Detail**: roles as `p-chip`s (label `RoleName (RoleId)`), each linking to `/app-roles/{roleId}` (AppRole exists)
- **Form (add + edit)**: `p-multiselect display="chip" [maxSelectedLabels]="9999"`, chips wrapped via `::ng-deep`
- Request field: `RoleIds: List<string>`
- Sync on save, in the same transaction as the INSERT/UPDATE:
  1. `DELETE FROM dbo.AppUserRole WHERE UserId = @UserId`
  2. `INSERT INTO dbo.AppUserRole (UserId, RoleId) VALUES (@UserId, @RoleId)` for each distinct, non-blank id
- Read on GET by id: separate query on the same connection.

Reverse side: the AppRole detail page's user chips now link to `/app-users/{userId}` (AppUser exists now).
`GET /api/lookups/appUsers` already exists and is reused unchanged (AppRole form).

---

## Query Filters

- **keyword**: LIKE (escaped) on `UserId`, `UserName`
- **IsActive**: tri-state `bool?` (null = all)
- **RoleId**: `EXISTS (SELECT 1 FROM dbo.AppUserRole ur WHERE ur.UserId = u.UserId AND ur.RoleId = @RoleId)`;
  dropdown from `/api/lookups/appRoles`
- **PasswordUpdatedTime** date range: `PasswordUpdatedFrom` (inclusive, `>= @From`) and `PasswordUpdatedTo`
  (inclusive, `< DATEADD(day, 1, @To)`), both `DateOnly?`
- Incoming query param `roleId` (e.g. `/app-users?roleId=Admin`) overrides saved filters.

---

## Lookup Endpoints Required

| Route | Status | Returns |
|-------|--------|---------|
| `GET /api/lookups/appRoles` | New | `{ roleId, roleName }[]` ordered by `RoleName, RoleId` |
| `GET /api/lookups/appUsers` | Exists | `{ userId, userName }[]` (used by AppRole; unchanged) |

---

## API Endpoints

| Method | Route | Notes |
|--------|-------|-------|
| `GET` | `/api/appUsers` | List all |
| `POST` | `/api/appUsers/query` | Filtered query (body: `AppUserQuery`) |
| `GET` | `/api/appUsers/{id}` | Get by UserId (string, no `:int`); 404 |
| `POST` | `/api/appUsers` | Create; 201 + Location; 409 duplicate UserId; 400 validation; 500 if default password not configured |
| `PUT` | `/api/appUsers` | Update (UserId from body, immutable); 204 / 404 / 400 |
| `DELETE` | `/api/appUsers/{id}` | Deletes the user's `AppUserRole` rows + the user in one transaction; 204 / 404 |

Deferred: `POST /api/appUsers/{id}/resetPassword` (the only path that may change `PasswordHash` after create).
No auth exceptions (the API has no auth yet).

---

## Backend Notes

### Models

```csharp
public class AppUser
{
    public int Pkid { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public DateTime? PasswordUpdatedTime { get; set; }   // read-only
    public int RoleCount { get; set; }                    // subquery count
    public List<AppRoleLookup> Roles { get; set; } = [];  // single-record reads only
    // NO PasswordHash
}

public class AppUserRequest
{
    public int Pkid { get; set; }                                    // ignored (non-PK identity)
    [Required, StringLength(200), EmailAddress] public string UserId { get; set; } = string.Empty;
    [Required, StringLength(200)] public string UserName { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public List<string> RoleIds { get; set; } = [];
    // NO PasswordHash / PasswordUpdatedTime
}

public class AppUserQuery
{
    public string? Keyword { get; set; }
    public bool? IsActive { get; set; }
    public string? RoleId { get; set; }
    public DateOnly? PasswordUpdatedFrom { get; set; }
    public DateOnly? PasswordUpdatedTo { get; set; }
}

public class AppRoleLookup { public string RoleId; public string RoleName; }
```

The controller trims `UserId` / `UserName`; whitespace-only returns 400.

### Password services

- `ISysConfigRepository.GetDefaultPasswordAsync()` → `string?`:
  `SELECT CASE WHEN ISJSON(configValue) = 1 THEN JSON_VALUE(configValue, '$.defaultPassword') END FROM dbo.SysConfig WHERE configKey = 'appConfig'`
- `PasswordHasher.Sha256Hex(string)` → `Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(pw)))`
- Controller: get default password → hash → `repository.CreateAsync(request, passwordHash)`.
  The repository interface takes the hash as a separate argument, so it can never come from the request body.

### SQL — SELECT

```sql
SELECT u.pkid AS Pkid, u.UserId, u.UserName, u.IsActive, u.PasswordUpdatedTime,
       (SELECT COUNT(*) FROM dbo.AppUserRole ur WHERE ur.UserId = u.UserId) AS RoleCount
FROM dbo.AppUser u
ORDER BY u.pkid DESC
```

Roles (by id): `SELECT r.RoleId, r.RoleName FROM dbo.AppUserRole ur JOIN dbo.AppRole r ON r.RoleId = ur.RoleId WHERE ur.UserId = @userId ORDER BY r.RoleName`

### SQL — INSERT

```sql
INSERT INTO dbo.AppUser (UserId, UserName, IsActive, PasswordHash)
VALUES (@UserId, @UserName, @IsActive, @PasswordHash)
```
No `SCOPE_IDENTITY()` needed: the key is the user-entered `UserId`; the created row is re-read by `UserId`.

### SQL — UPDATE

```sql
UPDATE dbo.AppUser SET UserName = @UserName, IsActive = @IsActive WHERE UserId = @UserId
```

### SQL — DELETE (one transaction)

```sql
DELETE FROM dbo.AppUserRole WHERE UserId = @userId;
DELETE FROM dbo.AppUser WHERE UserId = @userId;
```

### Special Column Notes

- No `nchar`, `date`, `time` or computed DB columns. `PasswordUpdatedTime` is `datetime` → `DateTime?` (display with the `+ 'Z'` UTC fix).
- `UserId` is compared case-insensitively by SQL Server's default collation; duplicate check uses `ExistsAsync`.
- RowAudit: the codebase has no `RowAuditWriter` / `RowAuditBadgeComponent`, so no audit logging (same as other features).

---

## Frontend Notes

### Routes

| Path | Component |
|------|-----------|
| `/app-users` | `AppUserList` |
| `/app-users/new` | `AppUserForm` |
| `/app-users/:id` | `AppUserDetail` |
| `/app-users/:id/edit` | `AppUserForm` |

### Angular model

```ts
export interface AppRoleLookup { roleId: string; roleName: string; }
export interface AppUser { pkid: number; userId: string; userName: string; isActive: boolean;
  passwordUpdatedTime: string | null; roleCount: number; roles: AppRoleLookup[]; }
export interface AppUserRequest { pkid: number; userId: string; userName: string; isActive: boolean; roleIds: string[]; }
export interface AppUserQuery { keyword?: string | null; isActive?: boolean | null; roleId?: string | null;
  passwordUpdatedFrom?: string | null; passwordUpdatedTo?: string | null; }
```
No password field anywhere. Service: string PK → `encodeURIComponent` in `getById` / `delete`.
`LookupService.appRoles()` + `appRoleLabel(r) = "RoleName (RoleId)"`.

### List

Columns: 主代碼, 帳號, 使用者名稱, 啟用 (`p-tag` 啟用/停用), 角色數, 密碼更新時間, 操作 (view / edit / delete).
Default sort `pkid` DESC. Drawer: keyword, 啟用 (`p-select` 全部/啟用/停用), 角色 (`p-select`), 密碼更新時間 from–to (`p-datepicker`).

### Delete Confirmation Message

```
確定要刪除使用者「${u.userName}（${u.userId}）」嗎？[此使用者有 N 個角色，指派關係會一併移除。]
```

### Session Storage Keys

| Key | Contents |
|-----|----------|
| `app-user-list-filters` | Last query filter values |
| `app-user-list-sort` | `{ field, order }` |
| `app-user-list-page` | `{ first, rows }` |

Incoming `?roleId=` overrides the saved filters (resets the others).

### Detail

`.card` 使用者資料: 主代碼, 帳號, 使用者名稱, 啟用 (tag), 密碼更新時間 (`—` when null).
`.card` 角色（N）: role chips linking to `/app-roles/{roleId}`, or 「尚未指派角色」.

### Form

| Field | Widget | Notes |
|---|---|---|
| userId | `pInputText type=email` | required, e-mail, max 200, trimmed; disabled in edit |
| userName | `pInputText` | required, max 200, trimmed |
| isActive | `p-checkbox [binary]` | default true |
| roleIds | `p-multiselect display="chip"` | from `/api/lookups/appRoles` |

Add mode shows a hint: 「新使用者將使用系統預設密碼」. No password inputs.

---

## Sidebar

Existing group `系統管理 Admin` → `使用者 AppUser`, icon `pi pi-users`, route `/app-users` (first item, before AppRole).

---

## Tests

| Side | File | Covers |
|---|---|---|
| Backend | `CMS.API.Tests/AppUsersApiTests.cs` | list order, keyword (incl. LIKE wildcard literal), IsActive, RoleId, date range filters; get (found / 404, no passwordHash in JSON); create (201 + Location, hash = SHA-256 lowercase hex of default password, PasswordUpdatedTime null, passwordHash in body ignored, 409 duplicate, 400 bad e-mail / blank, 500 when no default password); update (204, hash untouched, 404, 400); delete (204 removes roles, 404); `lookups/appRoles` |
| Backend | `CMS.API.Tests/PasswordHasherTests.cs` | known SHA-256 vector, lowercase 64-char |
| Backend | `FakeAppUserRepository.cs`, `FakeSysConfigRepository.cs` | in-memory repos |
| Frontend | `app-user.service.spec.ts` | URL / verb per method, `encodeURIComponent`; `lookup appRoles` URL |
| Frontend | `app-user-list.spec.ts`, `-detail.spec.ts`, `-form.spec.ts` | render, session storage, `?roleId`, delete confirm, required / e-mail, edit patch + locked PK, request has no password |
| Frontend | `app-role-detail.spec.ts` | user chip links to `/app-users/{id}` |

---

## Files

| Action | File |
|---|---|
| New | `src/CMS.API/Models/AppUser.cs`, `AppUserRequest.cs`, `AppUserQuery.cs`, `AppRoleLookup.cs` |
| New | `src/CMS.API/Repositories/IAppUserRepository.cs`, `AppUserRepository.cs`, `ISysConfigRepository.cs`, `SysConfigRepository.cs` |
| New | `src/CMS.API/Security/PasswordHasher.cs` |
| New | `src/CMS.API/Controllers/AppUsersController.cs` |
| Modify | `src/CMS.API/Program.cs`, `Controllers/LookupsController.cs`, `Repositories/ILookupRepository.cs`, `LookupRepository.cs` |
| New | `src/CMS.API.Tests/AppUsersApiTests.cs`, `PasswordHasherTests.cs`, `FakeAppUserRepository.cs`, `FakeSysConfigRepository.cs` |
| Modify | `src/CMS.API.Tests/CmsApiFactory.cs` |
| New | `src/CMS.NG/src/app/features/app-users/**` (model, service, testing, list, detail, form + specs) |
| Modify | `src/CMS.NG/src/app/app.routes.ts`, `app.ts`, `core/lookup.service.ts`, `features/app-roles/app-role-detail/*` (user chips link) |
