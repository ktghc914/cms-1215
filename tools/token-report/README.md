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
            "command": "powershell -NoProfile -ExecutionPolicy Bypass -File C:\\path\\to\\cms\\tools\\token-report\\Send-TokenReport.ps1"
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
