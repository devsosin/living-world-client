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
#   E2E_REAL_PG              0 = skip the restart/catch-up scenario (no throwaway Postgres); default: run it when docker works
#   E2E_PG_NAME              name of the throwaway Postgres container (default lw-e2e-pg-<pid>); removed on exit
#   E2E_PG_IMAGE             Postgres image (default postgres:16)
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

# Restart/catch-up scenario (catchup.spec.ts) needs a database: one throwaway Postgres, one database per
# viewport (the engine keeps a single world per database). Without docker the scenario is skipped.
pg_name="${E2E_PG_NAME:-lw-e2e-pg-$$}"
cleanup() { docker rm -f "$pg_name" >/dev/null 2>&1 || true; }
if [ "${E2E_REAL_PG:-1}" != "0" ] && docker info >/dev/null 2>&1; then
  trap cleanup EXIT INT TERM
  echo "==> postgres ($pg_name)"
  docker run -d --rm --name "$pg_name" -e POSTGRES_PASSWORD=e2e -p 127.0.0.1::5432 "${E2E_PG_IMAGE:-postgres:16}" >/dev/null
  for _ in $(seq 1 60); do
    docker exec "$pg_name" pg_isready -U postgres -h 127.0.0.1 >/dev/null 2>&1 && break
    sleep 1
  done
  docker exec "$pg_name" pg_isready -U postgres -h 127.0.0.1 >/dev/null || { echo "postgres did not start" >&2; exit 2; }
  for db in lw_desktop lw_mobile; do
    docker exec "$pg_name" psql -U postgres -h 127.0.0.1 -qc "create database $db" >/dev/null
  done
  # the published port is not reachable when Docker runs elsewhere (DOCKER_HOST); the container IP is
  pg_port="$(docker port "$pg_name" 5432/tcp | head -n1 | sed 's/.*://')"
  pg_ip="$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' "$pg_name" | awk '{print $1}')"
  pg_addr=""
  for addr in "127.0.0.1:$pg_port" "$pg_ip:5432"; do
    if timeout 3 bash -c "exec 3<>/dev/tcp/${addr%:*}/${addr#*:}" 2>/dev/null; then pg_addr="$addr"; break; fi
  done
  [ -n "$pg_addr" ] || { echo "postgres is not reachable from this host" >&2; exit 2; }
  export E2E_PG_URL_BASE="postgres://postgres:e2e@$pg_addr"
else
  echo "==> NOTE: no docker or E2E_REAL_PG=0: the restart/catch-up scenario (catchup.spec.ts) is skipped"
fi

echo "==> playwright (real server)"
# not exec: the trap above must still run to remove the container
pnpm exec playwright test -c playwright.real.config.ts "$@"
