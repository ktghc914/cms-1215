# Auth, users & passwords (API + UI)

Read before touching login / JWT, My Profile, passwords, `AppUser`, or role gating. General rules are in `CLAUDE.md`
and the auth basics in [conventions-api.md](conventions-api.md) / [conventions-ui.md](conventions-ui.md).

## Passwords (API)
- `PasswordHash` is never in a request or response model, nor in any Angular file. No password field in CRUD forms.
- Default password = `JSON_VALUE(configValue, '$.defaultPassword')` from `SysConfig` `appConfig`
  (`SysConfigRepository`; never read, return or log the rest of `configValue` — it holds `symmetricSecurityKey`).
- Hash = **SHA-256 over UTF-8, lowercase hex** (`Security/PasswordHasher.Sha256Hex`); must match the existing admin row.
- AppUser create sets the default hash; `PasswordUpdatedTime` stays NULL; AppUser updates never touch the hash.

## Login / JWT (API)
- `POST /api/Auth/login` `{ userId, password }` → `{ userId, userName, accessToken }`. `AuthRepository` checks
  UserId (exact, `COLLATE Latin1_General_BIN2`), `IsActive = 1` and the hash **in SQL**; the hash is never read back.
- Every failure is the same generic 401 `Invalid credentials.`; a missing / < 32-byte signing key is a 500.
- HS256, key = `JSON_VALUE(configValue, '$.symmetricSecurityKey')` read per request (never return or log it).
- Claims: `sub` = UserId, `name` = UserName, one `role` per AppUserRole.RoleId, `jti`; `exp` = `iat` + 24 h (`JwtTokenService`).
- Validation (`Security/JwtBearerSetup.cs`): `MapControllers().RequireAuthorization()`; only `AuthController.Login` (plus the API-key endpoint below) is
  `[AllowAnonymous]` (on the action; tests assert nothing else is). HS256 only, lifetime checked, no iss/aud;
  `MapInboundClaims = false`, `RoleClaimType = "role"`, `NameClaimType = "name"`. Key read per request (only with a
  Bearer header), so rotating it invalidates old tokens; missing / short key → 401. `UseCors` stays before `UseAuthentication`.

## Self-service endpoints (API)
- **My Profile:** `GET` / `PUT /api/Auth/profile` act on the token's `sub` only. PUT body `ProfileUpdateRequest { userName }`
  (no UserId / roles, so those JSON fields are ignored); required, trimmed, max 200. Returns `{ userId, userName, roleIds }`
  (404 if gone). Token not reissued — its `name` claim stays stale until next login.
- **Change password:** `POST /api/Auth/change-password` `{ currentPassword, newPassword, confirmNewPassword }`. Order:
  complexity (`Security/PasswordPolicy`: ≥ 8 chars, 3 of 4 classes upper / lower / digit / ASCII symbol) → new == confirm
  (ordinal) → new ≠ the system default password (hash compare; 400 on `newPassword`, bilingual; missing default → 500) → one `UPDATE … WHERE PasswordHash = @CurrentHash` setting hash + `PasswordUpdatedTime` (local now via
  `TimeProvider`). **200 `{ userId, userName, accessToken }`** (a full 24 h token with the user's current roles, so it also upgrades a restricted token); every failure is **400** (never 401 — that signs the UI out) with bilingual `title` + `errors[field]`. Not trimmed.
- **Reset password (Admin):** `POST /api/Auth/reset-password` `{ userId }`, `[Authorize(Roles = "Admin")]` on the action
  (non-Admin 403, no token 401). Reads `defaultPassword` per request (missing → 500); one `UPDATE` sets the default hash +
  `PasswordUpdatedTime` for the exact UserId (BIN2). 204 / 404.

## UI (`core/auth/`)
- `AuthService` keeps `{ userId, userName, accessToken }` in **session storage** (`cms-auth-profile`); roles from the
  token's `role` claim (string or array). Logout / 401 → `sessionStorage.clear()` + `/login`.
- `authInterceptor` adds `Bearer` only to `environment.apiBaseUrl` requests (never the login call) and handles 401 globally.
- **My Profile** (`/profile`, `core/auth/profile/`): linked from the topbar UserName (`UserMenu`). UserId / roles display-only
  (roles from `GET /api/Auth/profile`); `AuthService.updateUserName()` updates the session entry + `userName` signal.
- **Change password** (`core/auth/change-password/`, own `<form>` below My Profile): `type="password"`, untrimmed.
  `core/auth/password-policy.ts` mirrors the API `PasswordPolicy` — keep in sync. 400 with `errors.CurrentPassword` flags
  that field; toast shows the API `title`. Success clears the form and swaps the session to the returned token.
- **Reset to default** (AppUser edit, Admin only): shown when `isEdit() && auth.isAdmin()`; confirm first, then
  `AppUserService.resetPassword(userId)`. Hiding is cosmetic — the API enforces Admin (403).

## Anonymous API-key endpoint (the one exception besides Login)
- `POST /api/TokenReport` (`TokenReportController.Submit`) is `[AllowAnonymous]` + `[ApiKey]` (`Security/ApiKeyAttribute`), because
  the Claude Code `SessionEnd` hook has no JWT. Header `X-Api-Key` must equal config `TokenReport:ApiKey` (constant-time compare);
  missing / wrong → 401, empty / missing server key → 500 (never accepts everything). Runs as an authorization filter, so the key
  is checked before the body is bound. Never log or return the key.
- `AuthorizationApiTests` asserts the anonymous actions are exactly `AuthController.Login` and `TokenReportController.Submit`.
  Reasoning and the row-audit exemption: [ADR 0001](adr/0001-token-report-anonymous-endpoint-and-audit-exemption.md).
- Set the key per environment (user-secrets / env var `TokenReport__ApiKey`); it is not in `appsettings.json`.

## Forced password change (API; spec #13, [ADR 0002](adr/0002-restricted-token-global-authorization-policy.md))
- Login response gains `mustChangePassword`. When the password used equals `appConfig.defaultPassword` (read per request;
  missing -> 500) the token is **restricted**: 15 min (`JwtTokenService.RestrictedLifetime`), no `role` claims, a `pwd_change` claim.
- Default + fallback authorization policy (`Security/PasswordChangePolicy`): a `pwd_change` token gets 403 on every action
  except those marked `[AllowRestrictedToken]` (only `change-password`). `ForcedPasswordChangeApiTests` enumerates all actions.
- A full token issued before an Admin reset stays valid until it expires (up to 24 h); the reset bites at the next login.
- Tests: `FakeAuthRepository.DefaultUserId` is a user stored with the fake default password.
