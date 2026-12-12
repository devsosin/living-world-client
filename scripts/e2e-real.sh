#!/usr/bin/env bash
# Real-server e2e (dev only): builds world-engine from the server repo and runs Playwright against
# it, one fixed-seed engine + Vite dev server per viewport (desktop, phone). Not part of the default
# verify.sh. See README "Real-server e2e".
#
# Env:
#   SERVER_DIR               server checkout (default ../server); use a clean `develop` checkout
#   CARGO_TARGET_DIR         reuse a server build cache (default: <SERVER_DIR>/target)
#   WORLD_ENGINE_BIN         skip the build and use this binary
#   WORLD_ENGINE_SEED        fixed seed (default 7); TIME_SCALE game seconds per real second (default 600)
#   CHROMIUM_PATH            preinstalled Chromium when the bundled revision is missing
# Extra args go to `playwright test` (e.g. --project=desktop).
set -euo pipefail
cd "$(dirname "$0")/.."

server_dir="${SERVER_DIR:-../server}"
if [ -z "${WORLD_ENGINE_BIN:-}" ]; then
  [ -f "$server_dir/Cargo.toml" ] || { echo "SERVER_DIR not found: $server_dir" >&2; exit 2; }
  echo "==> cargo build -p world-engine ($server_dir)"
  target="${CARGO_TARGET_DIR:-$(cd "$server_dir" && pwd)/target}"
  (cd "$server_dir" && CARGO_TARGET_DIR="$target" cargo build -p world-engine)
  export WORLD_ENGINE_BIN="$target/debug/world-engine"
fi
[ -x "$WORLD_ENGINE_BIN" ] || { echo "world-engine binary missing: $WORLD_ENGINE_BIN" >&2; exit 2; }

echo "==> playwright (real server)"
exec pnpm exec playwright test -c playwright.real.config.ts "$@"
