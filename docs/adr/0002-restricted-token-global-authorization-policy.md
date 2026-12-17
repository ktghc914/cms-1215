# 0002. Restricted token enforced by the global authorization policy

Status: accepted (spec #13, ticket #14)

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
3. `AuthorizationApi`/`ForcedPasswordChangeApiTests` enumerate every controller action and assert 403 for a restricted
   token everywhere except change-password. `[AllowAnonymous]` stays exactly Login and the API-key endpoint (ADR 0001).

## Consequences

- No schema change; the state follows the current default password.
- A full token issued before an Admin reset stays valid until it expires (up to 24 h).
