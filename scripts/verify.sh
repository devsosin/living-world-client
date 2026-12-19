#!/usr/bin/env bash
# Local CI (no GitHub Actions): typecheck, lint, unit tests, build. Add --e2e for Playwright (mock API),
# --e2e-real for the real world-engine scenario (needs ../server, cargo; see scripts/e2e-real.sh).
# --quick (per-PR): typecheck + lint and unit tests only for files changed vs origin/develop (and uncommitted); no build.
# Usage: scripts/verify.sh [--quick] [--e2e] [--e2e-real]
set -euo pipefail
cd "$(dirname "$0")/.."

quick=0
e2e=0
e2e_real=0
for arg in "$@"; do
  case "$arg" in
    --quick) quick=1 ;;
    --e2e) e2e=1 ;;
    --e2e-real) e2e_real=1 ;;
    -h|--help) sed -n '2,6p' "$0"; exit 0 ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done

step() { printf '\n==> %s\n' "$*"; }

if [ "$quick" = 1 ]; then
  base="${VERIFY_BASE:-origin/develop}"
  git rev-parse --verify -q "$base" >/dev/null || { echo "quick: $base not found (git fetch origin develop)" >&2; exit 2; }
  # Committed changes since the merge base + staged/unstaged + untracked; deleted files dropped.
  changed=$( { git diff --name-only --diff-filter=d "$(git merge-base "$base" HEAD)" HEAD
               git diff --name-only --diff-filter=d HEAD
               git ls-files --others --exclude-standard; } | sort -u )
  code=$(printf '%s\n' "$changed" | grep -E '\.(ts|tsx|mjs|js)$' | grep -vE '^(node_modules|dist)/' || true)
  step "typecheck";  pnpm typecheck
  if [ -z "$code" ]; then
    echo "no changed code files: lint and tests skipped"
  else
    step "lint (changed files)"
    # shellcheck disable=SC2086
    pnpm exec eslint $code
    # `related` runs tests that import the changed files; changed test files run themselves. Tests that read
    # fixtures only through MSW handlers are covered because handlers are imported by src/test/setup.ts changes only.
    step "unit test (related to changed files)"
    # shellcheck disable=SC2086
    pnpm exec vitest related --run --passWithNoTests $code
  fi
  printf '\nverify --quick: OK (no build; run full verify before batch/merge)\n'
  exit 0
fi

step "typecheck";  pnpm typecheck
step "lint";       pnpm lint
step "unit test";  pnpm test
step "build";      pnpm build
step "bundle size budget"; node scripts/check-bundle-size.mjs
if [ "$e2e" = 1 ]; then
  step "e2e (needs: pnpm exec playwright install chromium)"
  pnpm e2e
fi
if [ "$e2e_real" = 1 ]; then
  step "e2e against the real world-engine (needs cargo + ../server)"
  pnpm e2e:real
fi
printf '\nverify: OK\n'
