<#
.SYNOPSIS
  Claude Code SessionEnd hook: reports the session's token usage to the CMS (spec #8, ticket #10). PowerShell 5.1.
.DESCRIPTION
  Reads the SessionEnd JSON from stdin (session_id, transcript_path, cwd), sums usage per model over the main and
  subagent transcripts, spools the payload, then flushes the spool (oldest first). Never fails the session: always exits 0.
.PARAMETER DryRun
  Write the payload JSON to stdout instead of spooling / sending.
#>
param([switch]$DryRun)

$ErrorActionPreference = 'Stop'

function Write-Err([string]$m) { [Console]::Error.WriteLine("token-report: $m") }

# git with stderr swallowed; PS 5.1 turns native stderr into a terminating error under -ErrorAction Stop.
function Invoke-Git([string[]]$GitArgs) {
    $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { $out = & git @GitArgs 2>$null; if ($LASTEXITCODE -eq 0 -and $out) { return ([string]($out -join "`n")).Trim() } }
    finally { $ErrorActionPreference = $old }
    return ''
}

function Get-ModelUsage([string[]]$Files) {
    $seen = @{}
    $byModel = @{}
    foreach ($f in $Files) {
        foreach ($line in [System.IO.File]::ReadLines($f)) {
            if ($line -notmatch '"usage"') { continue }
            try { $e = $line | ConvertFrom-Json } catch { continue }
            $m = $e.message
            if ($e.type -ne 'assistant' -or -not $m -or -not $m.usage -or -not $m.id) { continue }
            if (-not $m.model -or $m.model -eq '<synthetic>') { continue }
            if ($seen.ContainsKey($m.id)) { continue }
            $u = $m.usage
            $i = [int64]$u.input_tokens; $cw = [int64]$u.cache_creation_input_tokens
            $cr = [int64]$u.cache_read_input_tokens; $o = [int64]$u.output_tokens
            if (($i + $cw + $cr + $o) -eq 0) { continue }
            $seen[$m.id] = $true
            if (-not $byModel.ContainsKey($m.model)) {
                $byModel[$m.model] = [ordered]@{ model = [string]$m.model; inputTokens = [int64]0; cacheWriteTokens = [int64]0; cacheReadTokens = [int64]0; outputTokens = [int64]0 }
            }
            $r = $byModel[$m.model]
            $r.inputTokens += $i; $r.cacheWriteTokens += $cw; $r.cacheReadTokens += $cr; $r.outputTokens += $o
        }
    }
    return @($byModel.Keys | Sort-Object | ForEach-Object { $byModel[$_] })
}

function Get-Project([string]$Cwd) {
    $url = ''
    if ($Cwd -and (Test-Path -LiteralPath $Cwd)) { $url = Invoke-Git @('-C', $Cwd, 'remote', 'get-url', 'origin') }
    if ($url) {
        $url = $url -replace '\.git/?$', '' -replace '[\\/]+$', ''
        $parts = $url -split '[/:\\]' | Where-Object { $_ }
        if ($parts.Count -ge 2) { return "$($parts[-2])/$($parts[-1])" }
    }
    return (Split-Path -Leaf ($Cwd.TrimEnd('\', '/')))
}

function Send-Spool([string]$Dir, [string]$Url, [string]$Key) {
    $files = Get-ChildItem -LiteralPath $Dir -Filter '*.json' -File | Sort-Object LastWriteTime
    foreach ($file in $files) {
        $body = [System.IO.File]::ReadAllBytes($file.FullName)
        try {
            $null = Invoke-WebRequest -Uri $Url -Method Post -Body $body -ContentType 'application/json; charset=utf-8' `
                -Headers @{ 'X-Api-Key' = $Key } -TimeoutSec 5 -UseBasicParsing
            Remove-Item -LiteralPath $file.FullName -Force
        } catch {
            $resp = $_.Exception.Response
            $code = if ($resp) { [int]$resp.StatusCode } else { 0 }
            # Only permanent rejections are set aside. 401/403/404/408/429 (rotated key, wrong URL, throttling) keep
            # the file and stop the flush like a 5xx, so a fixable problem does not discard the backlog.
            if ($code -in 400, 409, 422) {
                $rej = Join-Path $Dir 'rejected'
                New-Item -ItemType Directory -Force -Path $rej | Out-Null
                Move-Item -LiteralPath $file.FullName -Destination (Join-Path $rej $file.Name) -Force
                Write-Err "$($file.Name) rejected ($code), moved to rejected/"
            } else {
                Write-Err "send failed for $($file.Name) ($code); keeping the spool for next time"
                break   # server down / slow: do not pay the timeout for every file
            }
        }
    }
}

try {
    $stdin = ($input | Out-String).Trim()
    if (-not $stdin) { Write-Err 'no stdin JSON'; exit 0 }
    $hook = $stdin | ConvertFrom-Json
    $sessionId = [string]$hook.session_id
    $transcript = [string]$hook.transcript_path
    $cwd = [string]$hook.cwd
    if (-not $sessionId -or -not $transcript -or -not (Test-Path -LiteralPath $transcript)) { Write-Err 'missing session_id or transcript'; exit 0 }

    $email = (Invoke-Git @('config', 'user.email')).ToLowerInvariant()
    if (-not $email) { Write-Err 'git config user.email is empty; skipping the report'; exit 0 }

    $files = @($transcript)
    $subDir = Join-Path ([System.IO.Path]::ChangeExtension($transcript, $null).TrimEnd('.')) 'subagents'
    if (Test-Path -LiteralPath $subDir) { $files += @(Get-ChildItem -LiteralPath $subDir -Filter '*.jsonl' -File -Recurse | ForEach-Object { $_.FullName }) }

    $models = @(Get-ModelUsage $files)
    if ($models.Count -eq 0) { Write-Err 'no usage found; nothing to report'; exit 0 }

    $payload = [ordered]@{
        sessionId = $sessionId
        userId    = $email
        project   = (Get-Project $cwd)
        endedAt   = (Get-Date).ToString("yyyy-MM-dd'T'HH:mm:sszzz")
        models    = $models
    }
    $json = ConvertTo-Json -InputObject $payload -Depth 5

    if ($DryRun) { Write-Output $json; exit 0 }

    $spool = Join-Path $env:USERPROFILE '.claude\token-report-spool'
    New-Item -ItemType Directory -Force -Path $spool | Out-Null
    [System.IO.File]::WriteAllText((Join-Path $spool "$sessionId.json"), $json, (New-Object System.Text.UTF8Encoding($false)))

    $url = $env:CMS_TOKEN_REPORT_URL; $key = $env:CMS_TOKEN_REPORT_KEY
    if (-not $url -or -not $key) { Write-Err 'CMS_TOKEN_REPORT_URL / CMS_TOKEN_REPORT_KEY not set; report kept in the spool'; exit 0 }
    Send-Spool $spool $url $key
} catch {
    Write-Err $_.Exception.Message
}
exit 0
