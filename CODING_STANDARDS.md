# Coding standards: cross-cutting conventions

Every new feature meets these. Hard rules and per-layer patterns: [CLAUDE.md](CLAUDE.md), [docs/conventions-api.md](docs/conventions-api.md), [docs/conventions-ui.md](docs/conventions-ui.md), [docs/auth.md](docs/auth.md).

## Row audit (`dbo.RowAudit`)
- [ ] Repository injects `IRowAuditWriter` (`Auditing/RowAuditWriter.cs`) and calls `LogInsertAsync` / `LogUpdateAsync` / `LogDeleteAsync`
      on the **same connection + transaction** as the change, so a failed change leaves no audit row.
- [ ] Update: load the row first (before), then `LogUpdateAsync(table, before, after, tx)`. Delete: load the row first, then log it.
- [ ] The writer fills the row; don't hand-build it: ActionDesc = first string property (Insert / Delete) or comma-separated changed
      column names (Update; nothing logged if nothing changed) · PrimaryKeyValues = `pkid` as string · UserName = JWT user, else `"system"` ·
      RowAudit's own `pkid` is IDENTITY, never inserted. The entity must expose a `Pkid` property.
      Pure-junction saves use `LogJunctionUpdateAsync` (one Update on the parent row; ActionDesc `MenuItemRole added: A,B; removed: C`).
- [ ] **Exempt:** `TokenUsageSession`, `TokenUsageDaily` (and seed-only `ModelPrice`) take no row audit and show no badge ([ADR 0001](docs/adr/0001-token-report-anonymous-endpoint-and-audit-exemption.md)).
- [ ] Detail page **and** form page (edit mode only) put `<app-row-audit-badge tableName="{Table}" [pkid]="…" />` in the `.page-header`
      right after the `<h1>`: latest change inline, full trail on click (`GET /api/rowaudit?tableName=&pkid=`). Specs add `provideRowAuditStub()`.

## Exceptions
- [ ] No per-controller try/catch for unexpected errors: `Errors/UnhandledExceptionHandler` logs full detail server-side and returns a
      generic 500 ProblemDetails (title + traceId; never stack traces or SQL). Deliberate 400 / 401 / 403 / 404 / 409 stay as they are.
- [ ] UI: `authInterceptor` toasts 5xx once (系統錯誤) and sends 401 to Login; pages use `toastHttpError(...)`, which skips 5xx.
