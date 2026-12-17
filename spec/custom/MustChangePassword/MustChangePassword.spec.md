https://github.com/ktghc914/cms-1215/issues/13

## Problem Statement

A user whose password is still the system default (a freshly seeded user, or one an Admin just reset with "Reset Password to Default") can sign in and use the whole CMS with a password that everybody knows. Nothing makes them choose their own.

## Solution

When a user logs in with the system default password, the API does not give them a normal session. It issues a short-lived **restricted token** that is accepted by exactly one endpoint, change-password. The UI sends them to a dedicated "you must change your password" page with no menu. When they set a new password (never the default again) the API returns a normal full token and they land in the app, signed in. Until then they cannot use any other part of the application or the API.

## User Stories

1. As a user logging in with the default password, I want to be told I must change it, so that I understand why I cannot reach the app yet.
2. As a user logging in with the default password, I want to be taken straight to a change-password page, so that I can fix it immediately.
3. As a user on that page, I want to see no sidebar or topbar menu, only a way to sign out, so that I cannot wander into other features.
4. As a user on that page, I want to enter my current (default) password, a new password and a confirmation, so that I can complete the change.
5. As a user, I want the same password complexity rules as the normal change-password form, so that the rules are consistent.
6. As a user, I want to be refused if my new password equals the default password, with a clear bilingual message on the new-password field, so that I do not end up forced again.
7. As a user, I want to be signed in as soon as the change succeeds, so that I do not have to log in a second time.
8. As a user, I want to land on the home page after the change, so that I can start working.
9. As a user, I want to sign out from the forced page, so that I can leave without changing the password.
10. As a user with a restricted session, I want any other URL I type to send me back to the forced page, so that I cannot bypass it through the address bar.
11. As a user with a restricted session who reloads the browser, I want to stay on the forced page, so that a reload is not a way around it.
12. As a user whose restricted token expires (15 minutes), I want to be signed out and asked to log in again, so that an abandoned session cannot linger.
13. As an Admin, I want a user I reset with "Reset Password to Default" to be forced to change at their next login, so that a reset password is never kept.
14. As an Admin, I want newly created users, who get the default password, to be forced to change at first login, so that new accounts are not left on the default.
15. As an Admin, I want the restricted state to follow the current system default password, so that no extra flag has to be maintained per user.
16. As an Admin, I want the restricted token to carry no roles, so that even my own account cannot use admin features before changing a default password.
17. As a security-minded owner, I want a restricted token rejected by every endpoint except change-password, so that the API itself, not only the UI, enforces the rule.
18. As a security-minded owner, I want new endpoints blocked for restricted tokens by default, so that a future endpoint cannot forget the rule.
19. As a security-minded owner, I want login to fail with a server error, not let the user in, when the default password is missing from configuration, so that a broken config cannot silently disable the control.
20. As a security-minded owner, I want the restricted token short-lived (15 minutes), so that a stolen one has little value.
21. As a developer, I want the existing seeded dev and test accounts, which use the default password, to be forced to change on next login, so that the behaviour is exercised for real.
22. As a developer, I want the API tests to log in as a default-password user without being locked out, so that existing tests keep passing.
23. As a user who is already on a non-default password, I want login and change-password to behave as today (apart from change-password now returning a new token), so that nothing else changes for me.
24. As a user changing my password from My Profile, I want my session updated with the new token returned by the API, so that my session stays valid.
25. As a maintainer, I want the 24 h window documented (a token issued before an Admin reset stays valid until it expires), so that the limit is a known, accepted behaviour.
26. As a maintainer, I want an ADR for the global fallback authorization policy, so that the reason for it is recorded.

## Implementation Decisions

- **Detection:** a user is "on the default password" when the stored password hash equals the hash of the current default password in the system configuration (`SysConfig` `appConfig`). No schema change and no `MustChangePassword` column. Changing the configured default flags every user whose hash matches the new value.
- **Login:** reads the default password on every request. If it is missing, login fails closed with a 500 (same posture as Reset). The login response gains `mustChangePassword: boolean`; the existing fields are unchanged. A flagged user gets HTTP 200 with a restricted token, not an error.
- **Restricted token:** HS256 like the normal token, same signing key. Lifetime 15 minutes, as a constant beside the 24 h one. No `role` claims. Carries `sub`, `name`, `jti` and a `pwd_change` claim. The server trusts only the claim; the login-response flag exists only so the UI can pick a screen.
- **Global enforcement:** a fallback authorization policy denies a token carrying `pwd_change` with 403 on every endpoint except change-password. Because it is the fallback policy, new endpoints are blocked by default. Logout is client-side only, so change-password is the whole allow-list. The existing anonymous endpoints (Login, token report) are unchanged.
- **change-password contract:** now always returns 200 `{ userId, userName, accessToken }` instead of 204; the token is a full token with the user's roles. Failures stay 400 with bilingual `title` + `errors[field]` (never 401). New rule: the new password may not equal the default password (compare hashes), a 400 on `newPassword` with a bilingual message. Existing order is kept (complexity, new == confirm, then the update), with the default check alongside the complexity check.
- **Stale tokens:** a full token issued before an Admin reset stays valid until it expires (up to 24 h). The reset takes effect at the next login. Accepted and documented in the auth doc.
- **UI:** `AuthService` records the restricted state from the login response and from the `pwd_change` claim when a stored session is reloaded. `authGuard` redirects a restricted session from every route to a dedicated forced change-password page, which reuses the existing change-password form and the shared password-policy mirror, hides the sidebar and topbar menu, and offers only "Sign out". On success the full token replaces the session entry and the user goes to the home page. A 401 (including an expired restricted token) uses the existing sign-out handling. My Profile change-password updates the session with the returned token.
- **Docs:** update the auth doc (login/JWT, change-password contract, UI, 24 h window) and add an ADR for the fallback policy.

## Testing Decisions

- A good test checks external behaviour only: HTTP status codes and bodies on the API, and rendered pages and redirects in the UI. No tests on the policy handler or hash comparison in isolation.
- **Seam 1 (backend):** HTTP through `CmsApiFactory` with the fake auth and system-config repositories, as in the existing auth tests. Cover: default-password login returns a restricted token and `mustChangePassword: true`; normal login is unchanged; the restricted token gets 403 on every endpoint except change-password, using one test that enumerates the controllers' actions like the existing anonymous-actions test; the restricted token has no roles; change-password rejects a new password equal to the default; Reset followed by login is restricted; a successful change returns 200 with a full token; missing default password makes login a 500.
- Prior art: `AuthApiTests`, `ChangePasswordApiTests`, `ResetPasswordApiTests`, `AuthorizationApiTests`. Existing tests that log in with the default password need a helper or a different password; the change-password tests and the AppUser service spec move from 204 to 200.
- **Seam 2 (frontend):** the existing Angular specs for the auth area. `AuthService` plus `authGuard`: a restricted session is redirected to the forced page from any route, including after a reload. The forced page: no menu, only Sign out, success swaps the token and goes home, the default-password error shows on the field.

## Out of Scope

- A per-user `MustChangePassword` column or any schema change.
- Invalidating already-issued full tokens when an Admin resets a password.
- Password expiry, history or rotation policy.
- A logout endpoint.
- Changes to the password complexity rules.

## Further Notes

- The seeded dev and test accounts use the system default password, so they are all forced to change on next login. That is expected.
- Contradicts nothing in ADR 0001; the anonymous-endpoint rule is unchanged and no endpoint becomes anonymous.
