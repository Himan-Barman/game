#!/usr/bin/env bash
set -euo pipefail

revision="${1:?Pass the Git commit to deploy}"
if [[ ! "$revision" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Expected a full Git commit SHA" >&2
  exit 2
fi

cd /opt/broplay
if [[ "$(git rev-parse HEAD)" != "$revision" ]]; then
  echo "Server checkout does not match the requested revision" >&2
  exit 2
fi

compose=(docker compose -f compose.production.yaml)
mkdir -p backups
backup="backups/pre-${revision}.dump"
backup_temp="${backup}.tmp"
build_log="$(mktemp)"
trap 'rm -f "$backup_temp" "$build_log"' EXIT

echo "Backing up the database before deploying ${revision:0:7}"
"${compose[@]}" exec -T database sh -c 'PGPASSWORD="$APP_PASSWORD" pg_dump -U broplay -d broplay -Fc' </dev/null > "$backup_temp"
test -s "$backup_temp"
mv "$backup_temp" "$backup"

echo "Building web and game containers"
if ! "${compose[@]}" build web game > "$build_log" 2>&1; then
  tail -n 80 "$build_log" >&2
  exit 1
fi

"${compose[@]}" up -d --no-build web game
game_container="$("${compose[@]}" ps -q game)"
web_container="$("${compose[@]}" ps -q web)"

echo "Checking the game, web, and HTTPS services"
healthy=false
for _ in $(seq 1 30); do
  if [[ -n "$game_container" && -n "$web_container" ]] \
    && [[ "$(docker inspect -f '{{.State.Health.Status}}' "$game_container" 2>/dev/null)" == healthy ]] \
    && [[ "$(docker inspect -f '{{.State.Status}}' "$web_container" 2>/dev/null)" == running ]] \
    && curl -fsS --max-time 5 --resolve smartcampuss.online:443:127.0.0.1 https://smartcampuss.online/api/config >/dev/null \
    && curl -fsS --max-time 5 --resolve smartcampuss.online:443:127.0.0.1 https://smartcampuss.online/ >/dev/null; then
    healthy=true
    break
  fi
  sleep 3
done

if [[ "$healthy" != true ]]; then
  "${compose[@]}" ps web game >&2
  "${compose[@]}" logs --tail 40 web game >&2
  echo "Deployment health check failed" >&2
  exit 1
fi

expected_migration="$(find server/migrations -maxdepth 1 -type f -name '[0-9][0-9][0-9]_*.sql' | wc -l)"
applied_migration="$("${compose[@]}" exec -T database psql -U broplay -d broplay -Atc 'SELECT max(version) FROM migrations' </dev/null | tr -d '\r')"
if [[ "$applied_migration" -ne "$expected_migration" ]]; then
  echo "Expected migration ${expected_migration}, found ${applied_migration}" >&2
  exit 1
fi

docker image prune -f >/dev/null
echo "Deployed ${revision:0:7}; migration ${applied_migration} applied; backup ${backup}"
