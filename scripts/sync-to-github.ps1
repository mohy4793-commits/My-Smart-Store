param(
    [string]$Message = ""
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

$env:GIT_TERMINAL_PROMPT = "0"
$env:GCM_INTERACTIVE = "never"

Write-Host "1/4 Checking TypeScript..." -ForegroundColor Cyan
& "$repoRoot\node_modules\.bin\tsc.cmd" --noEmit
if ($LASTEXITCODE -ne 0) { throw "TypeScript check failed!" }

Write-Host "2/4 Building frontend..." -ForegroundColor Cyan
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Vite build failed!" }

Write-Host "3/4 Checking Git changes..." -ForegroundColor Cyan
git add -A
$status = git status --short
if (-not $status) {
    Write-Host "No changes to commit. Repository is already up to date." -ForegroundColor Green
    exit 0
}
Write-Host $status

if (-not $Message) {
    $ts = Get-Date -Format "yyyy-MM-dd HH:mm"
    $Message = "Update My Smart Store ($ts)"
}

git commit -m $Message
if ($LASTEXITCODE -ne 0) { throw "Git commit failed!" }

Write-Host "4/4 Pushing to origin main..." -ForegroundColor Cyan
git push origin main
if ($LASTEXITCODE -ne 0) { throw "Git push failed!" }

Write-Host "Synced successfully to GitHub! GitHub Pages will auto-update shortly." -ForegroundColor Green
