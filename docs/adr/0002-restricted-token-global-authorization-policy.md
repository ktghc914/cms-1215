# 0002. Restricted token enforced by the global authorization policy

Status: accepted (spec #13, tickets #14-#17)

## Context

A user whose stored password equals the system default password must change it before using anything else. The API,
not only the UI, has to enforce this, and a future endpoint must not be able to forget the rule.

## Decision

1. Login issues a 15-minute **restricted token** (no `role` claims, a `pwd_change` claim) when the password used equals
   the configured default, and returns `mustChangePassword: true`. Login fails with a 500 when the default is not configured.
2. The **default and the fallback authorization policy** are one policy: authenticated, and a token carrying
   `pwd_change` only passes on an action marked `[AllowRestrictedToken]` (today only `change-password`). Anything else
   is 403. Because `MapControllers().RequireAuthorization()` uses the default policy and anything unmarked falls back to
   the same policy, a new endpoint is blocked for restricted tokens by default.
3. `ForcedPasswordChangeApiTests` enumerate every controller action and assert 403 for a restricted
   token everywhere except change-password. `[AllowAnonymous]` stays exactly Login and the API-key endpoint (ADR 0001).

## Alternatives considered

- **Make change-password the only authenticated-by-restricted-token endpoint via an anonymous endpoint** (e.g. login-time
  `[AllowAnonymous]` change-password taking userId + current password). Rejected: it adds a second unauthenticated,
  password-guessing surface and breaks the rule that only Login and the API-key endpoint are anonymous (ADR 0001).
- **Block in the UI only** (guard + hidden menu). Rejected: the API would still accept the default-password session on every
  endpoint, so anyone calling the API directly (or editing the SPA) bypasses the control.
- **Per-endpoint opt-out/opt-in attribute or filter** on each controller. Rejected: a new endpoint that forgets it is open to
  restricted tokens. A fallback policy makes the safe state the default and the single allow-list entry explicit.
- **A `MustChangePassword` column.** Rejected: schema change and a flag to maintain; comparing the hash to the current
  default needs neither.

## Consequences

- No schema change; the state follows the current default password.
- A full token issued before an Admin reset stays valid until it expires (up to 24 h); the reset bites at the next login.
- Change-password returns a full token (200) so the restricted session upgrades without a second login.
- The UI mirrors the rule (authGuard / forcedChangeGuard, no menu) for usability only; the API is the enforcement point.
