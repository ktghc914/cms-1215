# Coding standards: cross-cutting judgement calls

Mechanical rules live in `CMS.API.Tests/ArchitectureTests.cs` (no broad `catch` in controllers, writing repositories inject `IRowAuditWriter`, no string-built SQL), so they are not repeated here. Hard rules and per-layer patterns: [CLAUDE.md](CLAUDE.md), [docs/conventions-api.md](docs/conventions-api.md), [docs/conventions-ui.md](docs/conventions-ui.md), [docs/auth.md](docs/auth.md).

## Row audit (`dbo.RowAudit`)
- [ ] Audit calls (`LogInsertAsync` / `LogUpdateAsync` / `LogDeleteAsync`) use the **same connection + transaction** as the change, so a failed change leaves no audit row.
- [ ] Update and delete load the row first (before-image), then log it. Let the writer fill the row (`Auditing/RowAuditWriter.cs`); don't hand-build it. The entity must expose a `Pkid` property.
      Pure-junction saves use `LogJunctionUpdateAsync` (one Update on the parent row).
- [ ] A new audit exemption needs an ADR and an entry in `ArchitectureTests.AuditExempt`. Current exemption: token usage tables ([ADR 0001](docs/adr/0001-token-report-anonymous-endpoint-and-audit-exemption.md)).
- [ ] Detail page **and** form page (edit mode only) put `<app-row-audit-badge tableName="{Table}" [pkid]="…" />` in the `.page-header`
      right after the `<h1>`. Specs add `provideRowAuditStub()`. Exempt tables show no badge.

## Exceptions
- [ ] Unexpected errors reach `Errors/UnhandledExceptionHandler` (generic 500 ProblemDetails; never stack traces or SQL). Deliberate 400 / 401 / 403 / 404 / 409 stay explicit in the controller.
- [ ] UI: `authInterceptor` toasts 5xx once and sends 401 to Login; pages use `toastHttpError(...)`, which skips 5xx.
