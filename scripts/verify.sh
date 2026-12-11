#!/usr/bin/env bash
# Local CI (no GitHub Actions): typecheck, lint, unit tests, build. Add --e2e for Playwright.
# Usage: scripts/verify.sh [--e2e]
set -euo pipefail
cd "$(dirname "$0")/.."

e2e=0
for arg in "$@"; do
  case "$arg" in
    --e2e) e2e=1 ;;
    -h|--help) sed -n '2,3p' "$0"; exit 0 ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done

step() { printf '\n==> %s\n' "$*"; }

step "typecheck";  pnpm typecheck
step "lint";       pnpm lint
step "unit test";  pnpm test
step "build";      pnpm build
if [ "$e2e" = 1 ]; then
  step "e2e (needs: pnpm exec playwright install chromium)"
  pnpm e2e
fi
printf '\nverify: OK\n'
