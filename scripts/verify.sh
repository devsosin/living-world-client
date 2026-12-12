#!/usr/bin/env bash
# Local CI (no GitHub Actions): typecheck, lint, unit tests, build. Add --e2e for Playwright (mock API),
# --e2e-real for the real world-engine scenario (needs ../server, cargo; see scripts/e2e-real.sh).
# Usage: scripts/verify.sh [--e2e] [--e2e-real]
set -euo pipefail
cd "$(dirname "$0")/.."

e2e=0
e2e_real=0
for arg in "$@"; do
  case "$arg" in
    --e2e) e2e=1 ;;
    --e2e-real) e2e_real=1 ;;
    -h|--help) sed -n '2,4p' "$0"; exit 0 ;;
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
if [ "$e2e_real" = 1 ]; then
  step "e2e against the real world-engine (needs cargo + ../server)"
  pnpm e2e:real
fi
printf '\nverify: OK\n'
