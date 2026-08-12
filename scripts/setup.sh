#!/usr/bin/env bash
# Vitrin — first-run setup (macOS / Linux)
#
#   bash scripts/setup.sh
#
# Idempotent: safe to re-run. Copies project-local skills into .claude/skills
# and installs the six external skills listed in docs/SKILLS.md.

set -euo pipefail
cd "$(dirname "$0")/.."

echo
echo "=== Vitrin setup ==="
echo

# --- 1 · project-local skills ------------------------------------------------
TARGET=".claude/skills"
mkdir -p "$TARGET"
cp -R skills/. "$TARGET"/
echo "[ok] project skills copied -> $TARGET"
for d in skills/*/; do echo "     - $(basename "$d")"; done

# --- 2 · external skills -----------------------------------------------------
echo
echo "[..] installing external skills"
install_skill() {
  local repo="$1" skill="$2"
  if [ -d "$TARGET/$skill" ]; then
    echo "     - $skill (already present, skipped)"
    return
  fi
  echo "     - $skill"
  npx skills add "$repo" --skill "$skill" || \
    echo "       FAILED — install manually, see docs/SKILLS.md"
}

install_skill https://github.com/neondatabase/agent-skills                  neon-postgres
install_skill https://github.com/supabase/agent-skills                      supabase-postgres-best-practices
install_skill https://github.com/vercel-labs/agent-skills                   web-design-guidelines
install_skill https://github.com/anthropics/skills                          webapp-testing
install_skill https://github.com/currents-dev/playwright-best-practices-skill playwright-best-practices
install_skill https://github.com/obra/superpowers                           verification-before-completion

# --- 3 · env file ------------------------------------------------------------
echo
if [ ! -f .env.local ]; then
  cp .env.example .env.local
  echo "[ok] .env.local created from .env.example — fill it in"
else
  echo "[ok] .env.local already exists"
fi

# --- 4 · secret safety check -------------------------------------------------
if git ls-files --error-unmatch .env .env.local >/dev/null 2>&1; then
  echo
  echo "!! WARNING: an env file is tracked by git. Untrack it NOW:"
  echo "   git rm --cached .env .env.local"
  echo "   Then ROTATE every secret it contained — git history is permanent."
fi

echo
echo "=== done ==="
echo "Next: read CLAUDE.md, then start at 'Start here - the next task'."
echo
