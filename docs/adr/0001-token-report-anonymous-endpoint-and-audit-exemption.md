# 0001. Token report: anonymous API-key endpoint and row-audit exemption

Status: accepted (spec #8, ticket #9)

## Context

Claude Code `SessionEnd` hooks on developer machines submit token usage reports to `POST /api/TokenReport`. The hook has
no CMS login or JWT, so the endpoint cannot sit behind the global JWT rule. The data it writes is machine-generated
telemetry, written many times per session, not user-edited business data.

## Decision

1. **Anonymous API-key endpoint.** `TokenReportController.Submit` is `[AllowAnonymous]` plus the `[ApiKey]` filter
   (header `X-Api-Key` against config `TokenReport:ApiKey`, constant-time compare; 401 on a missing or wrong key, 500
   when the server key is not configured). This is a deliberate exception to "only `AuthController.Login` is
   `[AllowAnonymous]`. The exceptions are now exactly `AuthController.Login` and `TokenReportController.Submit`,
   asserted by `AuthorizationApiTests`. The read endpoints (`/daily`, `/filters`) stay JWT + Admin. The key is shared,
   and `userId` is self-reported, so spoofing by a key holder is accepted.
2. **No row audit for token usage tables.** `TokenUsageSession` and `TokenUsageDaily` are exempt from `dbo.RowAudit`
   (and `ModelPrice`, which is seed-only). Auditing every write would drown the audit trail, and the session ledger
   is itself the trail for the rollup. The report page has no row-audit badge.

## Consequences

- Any new anonymous action needs its own ADR and an update to the allow-list test.
- The tokens tables' repository does not inject `IRowAuditWriter`.
- Rotating the key means changing `TokenReport:ApiKey` on the server and `CMS_TOKEN_REPORT_KEY` on each machine.
