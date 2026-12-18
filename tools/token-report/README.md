# Token report hook

A user-level Claude Code `SessionEnd` hook (PowerShell 5.1, Windows only) that reports each session's token usage to
the CMS (`POST /api/TokenReport`, see `docs/adr/0001-*.md`). It never blocks or fails a session: it always exits 0.

## Install (once per machine)

Set two user environment variables:

| Variable | Value |
| --- | --- |
| `CMS_TOKEN_REPORT_URL` | e.g. `http://localhost:5000/api/TokenReport` |
| `CMS_TOKEN_REPORT_KEY` | the server's `TokenReport:ApiKey` |

Add to `~/.claude/settings.json` (user level, so every repository reports):

```json
{
  "hooks": {
    "SessionEnd": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "powershell -NoProfile -ExecutionPolicy Bypass -File C:/path/to/cms/tools/token-report/Send-TokenReport.ps1"
          }
        ]
      }
    ]
  }
}
```

## What it does

- Reads the hook stdin JSON (`session_id`, `transcript_path`, `cwd`), the main transcript and the session's
  `<transcript without .jsonl>\subagents\*.jsonl`.
- Counts each assistant `message.id` once; skips `<synthetic>` and zero-usage entries; sums per model.
- `userId` = `git config user.email` (empty: writes to stderr and skips, nothing spooled).
  `project` = origin remote as `owner/repo`, else the `cwd` folder name. `endedAt` = now, ISO 8601 with offset.
- Writes the payload to `~\.claude\token-report-spool\<sessionId>.json` (a newer payload overwrites), then sends the
  spool oldest first: 2xx deletes the file, a permanent rejection (400, 409, 422) moves it to `rejected\`, anything else (401, 403, 404, 408, 429, network error,
  5xx) keeps it (and stops the
  flush, so a down API costs one 5 s timeout, not one per file). Without the two env vars the report just stays spooled.

## Dry run (the check; no Pester)

```powershell
'{"session_id":"fixture-1","transcript_path":"tools\\token-report\\fixture\\sample-session.jsonl","cwd":"."}' |
  powershell -NoProfile -File tools\token-report\Send-TokenReport.ps1 -DryRun
```

Expected payload (`userId`, `project`, `endedAt` depend on your machine; `models` is fixed and is also in
`fixture\expected-models.json`). The fixture has a duplicated `message.id`, a `<synthetic>` entry, a zero-usage
entry and one subagent transcript (+5 / +100 / +15 on haiku):

```json
{
  "sessionId": "fixture-1",
  "userId": "you@example.com",
  "project": "owner/repo",
  "endedAt": "2026-12-17T09:13:08+08:00",
  "models": [
    { "model": "claude-haiku-4-5", "inputTokens": 25, "cacheWriteTokens": 300, "cacheReadTokens": 100, "outputTokens": 55 },
    { "model": "claude-opus-5-5", "inputTokens": 110, "cacheWriteTokens": 1000, "cacheReadTokens": 11000, "outputTokens": 250 }
  ]
}
```

## Dashboard (`/token-dashboard`, Admin only)

A read-only page over the same daily rollup as the usage report: the last 7 days against the 7 before, by model and
project, with a daily trend. It answers one question: *what is driving cost, and which way is it moving?* The API is
`GET /api/TokenReport/summary` (200 / 400 / 401 / 403).

**Run it, in order**

1. `npm install` in `src\CMS.NG` (adds `chart.js`).
2. Apply the sidebar row: `sqlcmd -S ".\SQLEXPRESS" -E -C -b -X -x -f 65001 -i database\menu.sql`.
3. Restart the API and `ng serve`, sign in as Admin, open **Token Dashboard** (or `/token-dashboard`).

**Check delivery before trusting the numbers**

- `~\.claude\token-report-spool` should hold no `*.json` and `rejected\` should be empty. Reports that are still queued
  are not in the dashboard yet.
- If files are stuck, check that `CMS_TOKEN_REPORT_URL` and `CMS_TOKEN_REPORT_KEY` are set (check the names, never print
  the key) and that the API is running, then end a session to flush.

**Pricing**

- Cost is an estimate at list price, summed from the stored `TokenUsageDaily.Cost`; the page never recomputes it.
- The hook counts 5-minute and 1-hour cache writes together, so every price row carries the 1-hour cache-write rate
  (2 x input). Any 5-minute cache writes are overstated.
- A model with no price shows a banner naming it and its earliest unpriced date (under the current filters; clear them
  first). Add a row for it to `database\modelprice.sql` with `EffectiveFrom` on or before that date, using published
  rates. Quote the model string exactly as reported and check it before pasting it into SQL. Then run
  `sqlcmd -S ".\SQLEXPRESS" -E -C -b -X -x -f 65001 -i database\modelprice.sql` (safe to re-run) and reload.
- While any row in either window is unpriced the page shows no percentage change for it, never `$0` or `Infinity`.

**Reading the page**

- Usage is dated by the Asia/Taipei day of each session's last end, so a long or resumed session can move between periods.
- The default window ends today, which is still partial (reports arrive when a session ends), so the comparison leans
  towards "down". Pick an end date of yesterday for a like-for-like week.
- "Latest reported date" is the newest day with data under the filters. It is not a completeness signal.
- With too little history for the previous window the page says so and hides the previous figures.

**Errors**

| Status | Meaning |
| --- | --- |
| 0 | the API is not running: `dotnet run --project CMS.API` from `src\`, then Retry |
| 400 | `from` is after `to`, the range is over 366 days, or a date is outside 2000-01-01..2100-12-31; the message names the fix |
| 401 | not signed in (the app signs you out) |
| 403 | the Admin role is required |
| 500 | server error; the panel shows a trace id to look up in the API log |
