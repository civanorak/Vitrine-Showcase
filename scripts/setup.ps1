# Vitrin - first-run setup (Windows / PowerShell)
#
#   powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
#
# Idempotent: safe to re-run. Copies project-local skills into .claude/skills
# and installs the six external skills listed in docs/SKILLS.md.

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

Write-Host "`n=== Vitrin setup ===`n" -ForegroundColor Cyan

# --- 1 · project-local skills ------------------------------------------------
$target = ".claude\skills"
New-Item -ItemType Directory -Force -Path $target | Out-Null
Copy-Item -Path "skills\*" -Destination $target -Recurse -Force
Write-Host "[ok] project skills copied -> $target" -ForegroundColor Green
Get-ChildItem "skills" -Directory | ForEach-Object { Write-Host "     - $($_.Name)" }

# --- 2 · external skills -----------------------------------------------------
$external = @(
  @{ repo = "https://github.com/neondatabase/agent-skills";                 skill = "neon-postgres" },
  @{ repo = "https://github.com/supabase/agent-skills";                     skill = "supabase-postgres-best-practices" },
  @{ repo = "https://github.com/vercel-labs/agent-skills";                  skill = "web-design-guidelines" },
  @{ repo = "https://github.com/anthropics/skills";                         skill = "webapp-testing" },
  @{ repo = "https://github.com/currents-dev/playwright-best-practices-skill"; skill = "playwright-best-practices" },
  @{ repo = "https://github.com/obra/superpowers";                          skill = "verification-before-completion" }
)

Write-Host "`n[..] installing external skills" -ForegroundColor Cyan
foreach ($s in $external) {
  if (Test-Path "$target\$($s.skill)") {
    Write-Host "     - $($s.skill) (already present, skipped)" -ForegroundColor DarkGray
    continue
  }
  Write-Host "     - $($s.skill)"
  & npx skills add $s.repo --skill $s.skill
  if ($LASTEXITCODE -ne 0) {
    Write-Host "       FAILED - install manually, see docs/SKILLS.md" -ForegroundColor Yellow
  }
}

# --- 3 · env file ------------------------------------------------------------
if (-not (Test-Path ".env.local")) {
  Copy-Item ".env.example" ".env.local"
  Write-Host "`n[ok] .env.local created from .env.example - fill it in" -ForegroundColor Green
} else {
  Write-Host "`n[ok] .env.local already exists" -ForegroundColor Green
}

# --- 4 · secret safety check -------------------------------------------------
# Skip cleanly when this is not (yet) a git repo - a fresh clone always is, but
# the very first local scaffold may not be, and that must not fail setup.
$tracked = $null
if (Test-Path ".git") {
  try { $tracked = & git ls-files --error-unmatch .env .env.local 2>$null } catch { $tracked = $null }
}
if ($tracked) {
  Write-Host "`n!! WARNING: an env file is tracked by git. Untrack it NOW:" -ForegroundColor Red
  Write-Host "   git rm --cached .env .env.local" -ForegroundColor Red
  Write-Host "   Then ROTATE every secret it contained - git history is permanent." -ForegroundColor Red
}

Write-Host "`n=== done ===" -ForegroundColor Cyan
Write-Host "Next: read CLAUDE.md, then start at 'Start here - the next task'.`n"
