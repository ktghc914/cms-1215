https://github.com/ktghc914/cms-1215/issues/8

## Problem Statement

The team uses Claude Code every day across several repositories, but nobody can see how many tokens each developer burns, on which project, with which model, or what that costs. Usage lives only in transcript files scattered across developers' machines, so an Admin has no way to answer "what did we spend on agents last month, and where?"

## Solution

Every time a Claude Code session ends on a developer's machine, a user-level `SessionEnd` hook reads that session's transcript, sums its token usage per model, and submits a **token consumption report** to the CMS API. The API validates the report, records it per session, and maintains a daily aggregate with one row per **UserId + date + project + model** (date in Asia/Taipei, UTC+8), including a cost computed server-side from a price table. If the API is unreachable, the hook spools the report locally and resends it at the next session end. Admins see the aggregate on a read-only **Agent Token Usage** report page in the CMS, with filters and totals.

## User Stories

1. As a developer, I want my token usage reported automatically when a Claude Code session ends, so that I never have to log anything by hand.
2. As a developer, I want the hook installed once at user level, so that sessions in every repository on my machine are reported, not just CMS sessions.
3. As a developer, I want the hook to never block or fail my session, so that reporting problems never get in the way of my work.
4. As a developer, I want the hook to finish quickly even when the CMS is down, so that closing a session stays fast.
5. As a developer, I want reports that could not be sent to be kept locally and resent at the next session end, so that no usage is lost when I am offline or the API is down.
6. As a developer, I want a resumed session to update its earlier report rather than be counted twice, so that totals stay correct.
7. As a developer, I want an older spooled report that arrives late to be ignored, so that it never rolls back newer totals.
8. As a developer, I want a report the API rejects as invalid to be set aside instead of retried forever, so that one bad payload does not clog the spool.
9. As a developer, I want my identity taken from my git email, so that I do not need to configure a separate user id.
10. As a developer without a git email configured, I want the hook to skip reporting with a clear message, so that I know why nothing is sent.
11. As a developer, I want my project identified by the git origin remote (e.g. `owner/repo`), so that worktrees and different clone folders of the same repo count as one project.
12. As a developer working in a folder without a git remote, I want the folder name used as the project, so that usage is still attributed somewhere sensible.
13. As a developer, I want usage from subagents included, so that the report reflects everything the session consumed.
14. As a developer, I want each API response counted once even though the transcript repeats it across several lines, so that tokens are not double-counted.
15. As a developer, I want synthetic and zero-usage entries ignored, so that they do not create empty model rows.
16. As a developer, I want a dry-run mode that writes the payload instead of sending it, so that I can check what would be reported.
17. As an Admin, I want a "Agent Token Usage" item in the sidebar, so that I can find the report.
18. As a non-Admin user, I should not see the report menu item or be able to call the report endpoints, so that usage data stays restricted.
19. As an Admin, I want the report to default to the current month, so that the most relevant data shows first.
20. As an Admin, I want to filter by date range, user, project, and model, so that I can answer specific questions.
21. As an Admin, I want the filter dropdowns to list the users, projects, and models that actually have data, so that I do not have to type them.
22. As an Admin, I want to see input, cache write, cache read, and output tokens separately, so that I understand where cost comes from (cache reads are far cheaper than input).
23. As an Admin, I want a cost per row computed from the model's price in effect on that date, so that historical rows keep the price that applied then.
24. As an Admin, I want a totals row for the filtered set, so that I can see the overall spend at a glance.
25. As an Admin, I want rows for models with no known price flagged "no price" and the totals to say how many rows were excluded from cost, so that I am not misled by an understated total.
26. As an Admin, I want an unknown model still recorded instead of rejected, so that usage is never lost just because pricing has not been added yet.
27. As an Admin, I want adding a missing price to back-fill the costs of rows that had none, so that the report becomes complete without resubmitting sessions.
28. As an Admin, I want each session dated by when it ended in Taipei time, so that dates are consistent no matter which timezone a developer's machine is in.
29. As an Admin, I want a session that is resumed on a later day to move to that later date, so that it is never split or duplicated across dates.
30. As an operator, I want the report endpoint protected by a shared API key from configuration, so that random callers cannot submit data.
31. As an operator, I want the endpoint to fail loudly (500) if the server key is not configured, so that a misconfiguration never silently accepts everything.
32. As a maintainer, I want the exception to the "only Login is anonymous" rule and the row-audit exemption recorded in an ADR and in the project docs, so that future contributors understand why this endpoint is different.

## Implementation Decisions

**Hook script (PowerShell 5.1, Windows-only for now)**
- Committed in this repo in a tools folder for token reporting, with a README that shows the user-level `SessionEnd` entry and the env vars `CMS_TOKEN_REPORT_URL` and `CMS_TOKEN_REPORT_KEY`.
- Reads the `SessionEnd` stdin JSON (`session_id`, `transcript_path`, `cwd`), the main transcript, and the session's subagent transcripts.
- Counts each assistant `message.id` once. Skips `<synthetic>` models and zero-usage entries. Per model it sums `input_tokens` → inputTokens, `cache_creation_input_tokens` → cacheWriteTokens, `cache_read_input_tokens` → cacheReadTokens, and `output_tokens` → outputTokens.
- `userId` = `git config user.email`. If that is empty, the hook skips the report and writes a line to stderr (no spool).
- `project` = the origin remote reduced to `owner/repo`, or the `cwd` folder name when there is no remote.
- `endedAt` = the current time, ISO 8601 with offset.
- `-DryRun` writes the payload JSON instead of sending it. A small fixture transcript is committed next to the script: a few assistant lines across two models, one duplicated `message.id`, and one `<synthetic>` entry.
- **Spool:** in the user's home `.claude/token-report-spool/`, one file per session named `<sessionId>.json`. A newer payload for the same session overwrites its file. On each session end the hook sends spooled files oldest first and deletes each on a 2xx. A 4xx moves the file to `rejected/`. Network errors and 5xx leave the file for next time.
- About a 5 s HTTP timeout. Always exits 0.

**API contract**
- `POST /api/TokenReport` is `[AllowAnonymous]` plus an API-key filter on header `X-Api-Key`. The key is config `TokenReport:ApiKey`, compared in constant time. A missing or wrong header returns 401. An empty or missing server key returns 500 at request time.
  ```json
  { "sessionId": "...", "userId": "a@b.com", "project": "owner/repo",
    "endedAt": "2026-12-16T23:41:05+08:00",
    "models": [ { "model": "claude-opus-5-5", "inputTokens": 0, "cacheWriteTokens": 0,
                  "cacheReadTokens": 0, "outputTokens": 0 } ] }
  ```
- **Validation:** each of these returns 400 ProblemDetails:
  - an `endedAt` without an offset
  - negative counts
  - the same model twice
  - an empty `models` list
  - blank sessionId, project, or model
  - values over the column lengths
  - a userId without `@`
- **Normalization:** userId is trimmed and lowercased. There is no FK to `AppUser`. The UserId is self-reported, and the team accepts the spoofing risk of a shared key.
- **ReportDate:** derived on the server by converting `endedAt` to Asia/Taipei and taking the date. The whole session goes to that date, and the client never sends a date.
- **Success:** 204 when stored. 200 with no change when the payload is stale, meaning its `endedAt` is older than the stored `EndedAt` for that SessionId.
- `GET /api/TokenReport/daily?from=&to=&userId=&project=&model=` is `[Authorize(Roles = "Admin")]`. It returns the aggregate rows plus totals (four token sums, the cost sum over priced rows, and the count of NULL-cost rows) in one response.
- `GET /api/TokenReport/filters` is Admin only. It returns the distinct userIds, projects, and models.
- No other endpoints: no edit or delete.

**Write path (repository, one transaction)**
1. Read the stored `EndedAt` for the SessionId. If the incoming value is older, return "stale" and change nothing.
2. Note the session's previous (UserId, ReportDate, Project) combination, if any.
3. Delete all `TokenUsageSession` rows for the SessionId and insert the new rows.
4. Recompute `TokenUsageDaily` for the old and new (UserId, ReportDate, Project) combinations as SUMs over `TokenUsageSession`. Delete daily rows that no longer have any sessions behind them.
5. Cost = Σ(count × rate / 1,000,000) using the `ModelPrice` row with the latest `EffectiveFrom` ≤ ReportDate for that exact model string. If no price exists, Cost is NULL.

**Schema (new DDL script for the token report)**
- `TokenUsageSession`: PK (SessionId `nvarchar(100)`, Model `nvarchar(100)`). Columns: UserId `nvarchar(320)`, Project `nvarchar(200)`, EndedAt `datetimeoffset`, ReportDate `date`, InputTokens / CacheWriteTokens / CacheReadTokens / OutputTokens `bigint`, ReceivedTime.
- `TokenUsageDaily`: PK (UserId, ReportDate, Project, Model). Columns: the four `bigint` counts, Cost `decimal(18,6) NULL`, UpdatedTime.
- `ModelPrice`: PK (Model, EffectiveFrom `date`). Columns: InputPerMTok, CacheWritePerMTok, CacheReadPerMTok, OutputPerMTok, each `decimal(18,6)`.
- Each table has a `pkid int IDENTITY` column that is not the PK. No FKs.
- `ModelPrice` is maintained only by an idempotent seed script, which ends by recomputing the cost of `TokenUsageDaily` rows whose Cost is NULL. There is no CRUD for it in this spec.

**Cross-cutting exceptions (an ADR plus doc updates)**
- The anonymous API-key endpoint is an exception to the hard rule "only `AuthController.Login` is `[AllowAnonymous]`". Update the CLAUDE.md hard rule and the auth doc, and allow-list exactly this one action in the authorization test.
- `TokenUsageSession` and `TokenUsageDaily` are exempt from row audit, because they are machine-written telemetry and the session ledger is the trail. Note this in the coding standards. The report page therefore has no row-audit badge.

**UI**
- A read-only list page, the Agent Token Usage report, behind `authGuard`. It has no detail, form, edit, or delete views.
- Filters: date range (defaults to the current month), user, project, and model. The dropdowns are fed by `/filters`.
- Columns: Date · User · Project · Model · In · Cache write · Cache read · Out · Cost, plus a totals row.
- A NULL cost shows a "no price" tag, and the totals note how many rows were excluded from cost.
- A service wraps `/daily` and `/filters`.
- Sidebar: a `MenuItem` row (LabelZh + LabelEn) appended to the idempotent menu seed with no `MenuItemRole` grants, so only Admin sees it.

## Testing Decisions

- Good tests exercise external behavior through the highest seam: HTTP in and HTTP out for the API, and the rendered page for the UI. They don't assert on internals.
- **API seam:** `CmsApiFactory` plus a `FakeTokenUsageRepository`, following the existing `*ApiTests` + `Fake*Repository` pattern (for example `CourseGroupsApiTests`, `ResetPasswordApiTests`). Cover:
  - the API-key filter: a missing or wrong key returns 401, an empty server key returns 500, the correct key is accepted without a JWT
  - every 400 validation case
  - email normalization
  - ReportDate derivation, by asserting what the fake received for offsets such as `+00:00` late evening (which rolls to the next Taipei day) and `+08:00`
  - 204 on stored and 200 on stale, as reported by the fake
  - `/daily` and `/filters`: 200 for Admin, 403 for non-Admin, 401 without a token
  - the updated authorization test, which asserts the anonymous actions are exactly `AuthController.Login` and the token report POST
- **No real-DB repository tests** (same decision as the dynamic menu). The SQL behaviors go on the manual verification list instead.
- **UI:** exactly one page spec (filters default to the current month, rows render, totals row, "no price" tag, filter changes re-query) and one service spec (URLs and query params). Prior art is the existing feature list page and service specs.
- **Hook script:** no Pester. `-DryRun` plus the committed fixture transcript are the check. Its expected payload has two models, the duplicate counted once, and no synthetic row.

**Manual verification list**
- [ ] Submitting the same session twice replaces it rather than doubling the counts.
- [ ] A stale `endedAt` changes nothing.
- [ ] A resumed session on a later Taipei date moves to the new date, and the old daily row is recomputed or removed.
- [ ] Cost uses the `ModelPrice` row in effect on ReportDate. An unknown model gets NULL cost, and running the seed after adding its price fills the cost in.
- [ ] `-DryRun` against the fixture produces the expected payload.
- [ ] With the API stopped, the hook spools the payload. At the next session end, with the API running, the spool is flushed oldest first and the files are deleted.
- [ ] A 4xx response moves the spool file to `rejected/`.
- [ ] With no git email set, the hook skips and writes to stderr. The hook always exits 0 and never delays the session noticeably.
- [ ] The menu item is visible to Admin only, and a non-Admin is refused by the API.

## Out of Scope

- CRUD UI or API for `ModelPrice`, which is seed-only for now.
- macOS and Linux support for the hook (no bash or Node version).
- Per-user API keys, and linking reports to `AppUser`.
- Splitting a session's usage across the dates of its individual messages.
- Detail, edit, or delete of usage rows, charts, and export.
- Non-Admin access to the report, and per-user "my usage" views.
- Row audit on the token usage tables.

## Further Notes

- Facts about Claude Code that the design depends on:
  - `SessionEnd` runs again when a session is resumed, against the same, now longer, transcript.
  - Transcripts carry no cost.
  - One API response can appear on several transcript lines with the same `message.id`.
- The repo has no `GLOSSARY.md` and no ADR folder yet. This feature's ADR will be the first one.
- The UI group label for the menu item should follow the existing bilingual `中文 English` convention, for example `代理 Token 用量 Agent Token Usage`.
