# Auth, users & passwords (API + UI)

Read before touching login / JWT, My Profile, passwords, `AppUser`, or role gating. General rules are in `CLAUDE.md`
and the auth basics in [conventions-api.md](conventions-api.md) / [conventions-ui.md](conventions-ui.md).

## Passwords (API)
- `PasswordHash` is never in a request or response model, nor in any Angular file. No password field in CRUD forms.
- Default password = `JSON_VALUE(configValue, '$.defaultPassword')` from `SysConfig` `appConfig`
  (`SysConfigRepository`; never read, return or log the rest of `configValue` — it holds `symmetricSecurityKey`).
- Hash = **salted PBKDF2-SHA256** (`pbkdf2-sha256$iterations$salt$hash`, `Security/PasswordHasher.Hash`). Older rows are unsalted **SHA-256 hex** (64 chars): they still verify, and a successful sign-in replaces them with a current hash (see "Password hash upgrade"). The hash is verified in the API, not in SQL.
- AppUser create sets the default hash; `PasswordUpdatedTime` stays NULL; AppUser updates never touch the hash.

## Login / JWT (API)
- `POST /api/Auth/login` `{ userId, password }` → `{ userId, userName, accessToken, mustChangePassword }` (see [Forced password change](#forced-password-change-api--ui-spec-13-adr-0002)). `AuthRepository` checks
  UserId (exact, `COLLATE Latin1_General_BIN2`), `IsActive = 1` and the hash **in SQL**; the hash is never read back.
- Every failure is the same generic 401 `Invalid credentials.`; a missing / < 32-byte signing key is a 500.
- HS256, key = the `Jwt:SigningKey` setting (environment variable `Jwt__SigningKey`) when it is at least 32 bytes, else `JSON_VALUE(configValue, '$.symmetricSecurityKey')`; read per request (never return or log it). A too-short setting is ignored. Changing the key signs everyone out.
- Claims: `sub` = UserId, `name` = UserName, one `role` per AppUserRole.RoleId, `jti`; `exp` = `iat` + 24 h (`JwtTokenService`). A default-password login gets a restricted token instead (below).
- Validation (`Security/JwtBearerSetup.cs`): `MapControllers().RequireAuthorization()`; only `AuthController.Login` (plus the API-key endpoint below) is
  `[AllowAnonymous]` (on the action; tests assert nothing else is). HS256 only, lifetime checked, no iss/aud;
  `MapInboundClaims = false`, `RoleClaimType = "role"`, `NameClaimType = "name"`. Key read per request (only with a
  Bearer header), so rotating it invalidates old tokens; missing / short key → 401. `UseCors` stays before `UseAuthentication`.

## Self-service endpoints (API)
- **My Profile:** `GET` / `PUT /api/Auth/profile` act on the token's `sub` only. PUT body `ProfileUpdateRequest { userName }`
  (no UserId / roles, so those JSON fields are ignored); required, trimmed, max 200. Returns `{ userId, userName, roleIds }`
  (404 if gone). Token not reissued — its `name` claim stays stale until next login.
- **Change password:** `POST /api/Auth/change-password` `{ currentPassword, newPassword, confirmNewPassword }`. Order:
  complexity (`Security/PasswordPolicy`: ≥ 8 chars, 3 of 4 classes upper / lower / digit / ASCII symbol) → current password verified → new == confirm
  (ordinal) → new ≠ the system default password (hash compare; 400 on `newPassword`, bilingual; missing default → 500) → one `UPDATE … WHERE PasswordHash = @CurrentHash` setting hash + `PasswordUpdatedTime` (local now via
  `TimeProvider`). **200 `{ userId, userName, accessToken }`** (a full 24 h token with the user's current roles, so it also upgrades a restricted token); every failure is **400** (never 401 — that signs the UI out) with bilingual `title` + `errors[field]`. Not trimmed.
- **Reset password (Admin):** `POST /api/Auth/reset-password` `{ userId }`, `[Authorize(Roles = "Admin")]` on the action
  (non-Admin 403, no token 401). Generates a random one-time password (`PasswordGenerator`), stores its hash and sets
  `PasswordUpdatedTime` + `MustChangePassword` for the exact UserId (BIN2). **200** `{ initialPassword }` (shown once, never logged or stored in clear) / 404.

## Security event log (API)
- `Security/SecurityLog` writes named events (ids 4001-4006): login failed / succeeded, password changed / rejected, password reset (actor + target), access denied (menu grant). Failures are warnings.
- Never pass a password, hash, token or key to it. User ids come from callers, so `SecurityLog.Clean` strips control characters and caps the length (no forged log lines).
- `SecurityEventLoggingTests` captures the log and asserts no secret appears.

## Administrator safeguards (API)
- `DELETE /api/appUsers/{id}`: 409 when it is the caller's own account (case-insensitive), or the last active Admin.
- `PUT /api/appUsers`: 409 when it would deactivate the last active Admin or remove their Admin role (editing other fields is fine).
- "Last" counts active users holding the Admin role (`IAppUserRepository.CountActiveInRoleAsync`); inactive admins don't count. Messages are bilingual (`AppUsersController.LastAdminMessage`).

## Menu grants on business endpoints (API)
- `[RequireMenuItem("<MenuItemId>")]` (`Security/RequireMenuItemAttribute`) on Courses, CourseGroups, FeaturedPromoItems, Partners and PublishStatuses:
  Admin passes; anyone else needs a role granted that menu item, judged by the same `MenuVisibility` rule as the sidebar (inactive item or group = not callable).
  No grant -> 403 (no token is still 401). A new business controller must carry the attribute.
- `GET /api/rowaudit` applies the same check to the requested `tableName` (table name = menu item id); unknown tables are Admin-only.
- Lookups and `/api/menu/mine` stay open to any signed-in user.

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

## Forced password change (API + UI; spec #13, [ADR 0002](adr/0002-restricted-token-global-authorization-policy.md))
A user must change their password before using anything else when **either** the row has `MustChangePassword = 1` (set on create and on admin reset, cleared by a successful change) **or** the stored password equals the system default (`appConfig.defaultPassword`, kept for older accounts). New and reset accounts get a **random one-time password** (16 characters, meets the password policy), returned once to the administrator; there is no shared default for them. Schema: `database/appuser-must-change.sql` (idempotent).

**Login**
- Reads the default password per request; missing -> 500 (fails closed, same posture as Reset). Response gains
  `mustChangePassword: boolean`; a flagged user still gets **200**, with a **restricted token**.
- Restricted token: HS256, same key, **15 min** (`JwtTokenService.RestrictedLifetime`), claims `sub`, `name`, `jti` and
  `pwd_change`, **no `role` claims** (so not even an Admin can use admin features). The server trusts only the claim; the
  response flag just lets the UI pick a screen.

**Fallback authorization policy** (`Security/PasswordChangePolicy`, registered in `Program.cs`)
- One policy is both `DefaultPolicy` (used by `MapControllers().RequireAuthorization()`) and `FallbackPolicy`: authenticated, and a
  `pwd_change` token passes only on an action marked `[AllowRestrictedToken]`; anything else is **403**. Today only
  `change-password` is marked; logout is client-side, so that is the whole allow-list. A new endpoint is blocked for restricted
  tokens by default; it never needs to remember a rule.
- `[AllowAnonymous]` is unchanged (Login, token report). `ForcedPasswordChangeApiTests` enumerates every controller action and
  asserts 403 for a restricted token except change-password. Why a policy and not an anonymous endpoint or UI-only block: ADR 0002.

**Change-password contract** (details under Self-service endpoints): always **200 `{ userId, userName, accessToken }`** (was 204)
with a *full* 24 h token carrying the user's roles; failures stay 400 (bilingual `title` + `errors[field]`, never 401). New rule:
the new password may not equal the default (400 on `newPassword`, bilingual).

**UI**
- `AuthService` is restricted when the stored token carries `pwd_change` (`mustChangePassword` computed signal, read from the claim,
  not from storage), so the state survives a reload. Login stores the token like any other.
- `authGuard` (parent route, also `canActivateChild`): a signed-in restricted session is redirected from **every** app route to
  `/change-password-required`; an expired token (the 15 min one included) is cleared and sent to `/login`.
- `forcedChangeGuard` on `/change-password-required` (outside the guarded shell): signed out -> `/login`; full session -> `/`.
- `ForcedChangePassword` (`core/auth/forced-change-password/`): bilingual notice, the shared `<app-change-password [forced]="true">`
  form (same policy mirror; the default-password 400 shows on the new-password field) and a 登出 button as the only other action.
  `App.showShell` hides the sidebar and topbar menu while restricted. Success swaps the session to the returned full token and
  navigates to `/`.
- My Profile's change-password form uses the same component: on success the session is swapped to the returned token, so it stays valid.

**24 h stale-token window:** an Admin reset does not invalidate tokens already issued. A *full* token issued before the reset
stays valid until it expires (up to **24 h**); the reset takes effect at the next login. Accepted and out of scope (no token
revocation, no logout endpoint).

**Tests:** in the backend tests, `FakeAuthRepository.DefaultUserId` is a user whose stored hash is that of the fake default password, so logging in as that user yields a restricted token.

## Sign-in throttling

Repeated failed sign-ins are slowed down by `LoginThrottle` (in memory, so it resets when the API restarts):

- Failures are counted per account + caller address. After 5 within 15 minutes that pair is refused for 15 minutes. A successful sign-in clears its count.
- Failures from one caller address in total (any account, including unknown ones) are capped at 30 per 15 minutes.
- A refused attempt returns 429 with a `Retry-After` header and a bilingual message, and the password is not checked, so a correct password is refused too until the lockout ends. The attempt is logged as a warning (event 4007, no password).
- Because the count includes the caller address, someone guessing from another address cannot lock a real user out. Behind a proxy the address is the proxy's unless forwarded headers are configured by the deployment.
- The sign-in page already shows the 429 message, so there is no frontend change.

## Token validation settings

Every token carries a fixed issuer and audience, and the API requires both (a token without them, or with other values, is a 401). The clock skew allowed on expiry is 1 minute instead of the default 5. The signing key is still read from the system configuration, as before; tokens issued before this change have no issuer or audience, so everyone signs in again once after the API is updated.

## Session checks (revocation)

After a token's signature and lifetime check out, `SessionStateCheck` compares it with the account, so a token stops working before it expires when:

- the account is deleted or deactivated,
- the password was changed or reset after the token was issued (2 seconds of tolerance; the password time is stored as server-local time),
- the user's roles no longer match the token's roles (a restricted token, issued while the default password is still in use, has no roles and skips this check).

The caller gets 401 and the sign-in page asks for a fresh login. Each rejection is logged as a warning (event 4008, user id and reason only). The check costs one small read per request. The token lifetime itself is unchanged (24 hours; 15 minutes for a restricted token). Changing your own password returns a new token, so that session carries on; your other sessions are signed out.

## Password hash upgrade
- Sign-in reads the user's stored hash and verifies the password in the API (`PasswordHasher.Verify`, constant-time). An unknown account still spends the same hashing time, so the response time does not show whether an account exists.
- A hash in the old SHA-256 format, or with fewer iterations than `PasswordHasher.DefaultIterations`, is replaced after a successful sign-in (`UpgradePasswordHashAsync`). The update only applies if the stored value is unchanged, and it does **not** touch `PasswordUpdatedTime`, so other sessions stay valid.
- Change password, admin reset and new accounts write the new format directly. No data migration is needed; accounts that never sign in keep the old hash until they do.
- To raise the work factor later, change `DefaultIterations`; existing hashes are upgraded on their next sign-in.
