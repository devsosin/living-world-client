#!/usr/bin/env bash
# PHASE 3 real-server e2e (dev only, CLT-41): AI dialogue/staging/degraded, battle replay, floating combat text, scenes.
# Starts the server repo's e2e stack (scripts/e2e-server.sh: throwaway Postgres + world-engine + ai-worker +
# scheduler-worker, high time scale, own port 8710) unless one is already answering, runs Playwright against it and
# stops it again. Never the owner's server (8701). Not part of verify.sh. See README "PHASE 3 e2e".
#
# Env:
#   SERVER_DIR     server checkout (default ../server); use a clean `develop` checkout
#   E2E_AI_MODE    mock (default, deterministic AI) | replay (needs a recorded snapshot, see server #374)
#   E2E_AI_URL     use this already running stack instead of starting one (default http://127.0.0.1:8710)
#   E2E_SHOT_DIR   where key screenshots go
#   CHROMIUM_PATH  preinstalled Chromium when the bundled revision is missing
# Extra args go to `playwright test`.
set -euo pipefail
cd "$(dirname "$0")/.."

url="${E2E_AI_URL:-http://127.0.0.1:8710}"
case "$url" in *:8701*) echo "refusing 8701 (owner's world)" >&2; exit 2 ;; esac
export E2E_AI_URL="$url"

server_pid=""
cleanup() { [ -n "$server_pid" ] && kill "$server_pid" 2>/dev/null && wait "$server_pid" 2>/dev/null || true; }
if ! curl -fsS -m 3 "$url/health" >/dev/null 2>&1; then
  server_dir="${SERVER_DIR:-../server}"
  [ -x "$server_dir/scripts/e2e-server.sh" ] || { echo "no stack at $url and no $server_dir/scripts/e2e-server.sh" >&2; exit 2; }
  port="${url##*:}"
  log="$(mktemp -t lw-e2e-ai-XXXXXX.log)"
  trap cleanup EXIT INT TERM
  # The server script's Postgres wait can race the image's init restart (server issue): a stack that dies early is started again.
  for attempt in 1 2 3; do
    echo "==> e2e stack (AI_MODE=${E2E_AI_MODE:-mock}) on :$port, try $attempt, log $log"
    (cd "$server_dir" && E2E_PORT="$port" exec scripts/e2e-server.sh "${E2E_AI_MODE:-mock}") >"$log" 2>&1 &
    server_pid=$!
    for _ in $(seq 1 600); do
      curl -fsS -m 2 "$url/health" >/dev/null 2>&1 && break 2
      kill -0 "$server_pid" 2>/dev/null || break
      sleep 1
    done
    cleanup; server_pid=""
  done
  curl -fsS -m 2 "$url/health" >/dev/null || { cat "$log" >&2; echo "e2e stack did not start" >&2; exit 2; }
else
  echo "==> using the stack already running at $url (its world keeps its state; a fresh stack is deterministic)"
fi
curl -fsS -m 5 "$url/api/ai/status" | head -c 120; echo

echo "==> playwright (PHASE 3)"
pnpm exec playwright test -c playwright.ai.config.ts "$@"
