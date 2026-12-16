# Prepares a git worktree of this repo for tests: installs the Angular packages.
# appsettings*.json are tracked, so the worktree already has them from checkout.
# Usage: powershell -File scripts\setup-worktree.ps1 [-Path <worktree root>]   (default: current directory)
param([string]$Path = '.')

$ErrorActionPreference = 'Stop'
$ng = Join-Path (Resolve-Path $Path) 'src\CMS.NG'
if (-not (Test-Path (Join-Path $ng 'package.json'))) { throw "No src\CMS.NG\package.json under $Path" }

Push-Location $ng
try {
    npm ci
    if ($LASTEXITCODE -ne 0) { throw "npm ci failed ($LASTEXITCODE)" }
} finally {
    Pop-Location
}
