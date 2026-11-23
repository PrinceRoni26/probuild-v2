# ProBuild V2 - one-time setup. Run from this folder:
#   powershell -ExecutionPolicy Bypass -File .\setup.ps1
$ErrorActionPreference = "Continue"
function Step($t) { Write-Host "`n=== $t ===" -ForegroundColor Cyan }
function RefreshPath { $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") }
Set-Location $PSScriptRoot

Step "1/6 Checking Node and Git"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js not found. Install the LTS from https://nodejs.org then rerun." }
$nodeMajor = [int]((node -v).TrimStart('v').Split('.')[0])
if ($nodeMajor -lt 20) { throw "Node $(node -v) is too old. Install Node 20+ LTS then rerun." }
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "Git not found. Install from https://git-scm.com then rerun." }
Write-Host "Node $(node -v), $(git --version)"

Step "2/6 Claude Code"
if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { npm.cmd install -g @anthropic-ai/claude-code; RefreshPath }
claude --version

Step "3/6 Git repository"
if (-not (Test-Path .git)) { git init -b main }
git add .gitignore setup.ps1
git diff --cached --quiet; if ($LASTEXITCODE -ne 0) { git commit -m "chore: project setup" }

Step "4/6 GitHub (a browser window will open - sign in and approve)"
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
  winget install --id GitHub.cli -e --accept-source-agreements --accept-package-agreements
  RefreshPath
}
gh auth status 2>$null; if ($LASTEXITCODE -ne 0) { gh auth login --hostname github.com --git-protocol https --web }
$remote = git remote 2>$null
if ($remote -notcontains "origin") { gh repo create probuild-v2 --private --source . --remote origin --push }
else { git push -u origin main }

Step "5/6 Supabase CLI (a browser window will open - sign in)"
npx --yes supabase@latest login
if (-not (Test-Path supabase\config.toml)) { npx --yes supabase@latest init }
$ref = Read-Host "Paste your Supabase Project ID (ref) - Project Settings > General"
npx --yes supabase@latest link --project-ref $ref.Trim()

Step "6/6 Supabase keys"
Write-Host "Notepad will open .env.local. Paste URL + keys from Supabase > Project Settings > API Keys, save, close."
Start-Process notepad .env.local -Wait
git check-ignore -q .env.local; if ($LASTEXITCODE -eq 0) { Write-Host ".env.local is git-ignored (good)." -ForegroundColor Green } else { Write-Warning ".env.local is NOT ignored - do not commit!" }

Write-Host "`nAll set. Start Claude Code with:" -ForegroundColor Green
Write-Host "  claude --add-dir ..\prodisenyo-probuild" -ForegroundColor Yellow
