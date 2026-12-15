#!/usr/bin/env bash
# PHASE 2 e2e against the running play-test server (../play-test, port 8702; never 8701). On demand only:
# not part of verify.sh. Refresh the server first to test current develop: ../play-test/refresh.sh
# Env:
#   E2E_LIVE_URL    server URL (default http://localhost:8702)
#   E2E_SHOT_DIR    where key screenshots go (default test-results/live-shots)
#   CHROMIUM_PATH   preinstalled Chromium when the bundled revision is missing
# Extra args go to `playwright test`.
set -euo pipefail
cd "$(dirname "$0")/.."
url="${E2E_LIVE_URL:-http://localhost:8702}"
case "$url" in *:8701*) echo "refusing 8701 (owner's world)" >&2; exit 2 ;; esac
curl -fsS -m 10 "$url/api/health" >/dev/null || { echo "no server at $url (run ../play-test/refresh.sh)" >&2; exit 2; }
exec pnpm exec playwright test -c playwright.live.config.ts "$@"
