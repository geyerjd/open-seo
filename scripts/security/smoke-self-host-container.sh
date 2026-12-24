#!/bin/sh
set -eu

image=${1:-local/security-self-host:scan}
name="openseo-selfhost-smoke-$$"

cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

docker run -d --name "$name" \
  -e AUTH_MODE=local_noauth \
  -e OPENSEO_TELEMETRY_DISABLED=1 \
  "$image" >/dev/null

wait_for_health() {
  attempts=$1
  while [ "$attempts" -gt 0 ]; do
    if [ "$(docker inspect -f '{{.State.Running}}' "$name" 2>/dev/null || true)" != true ]; then
      docker logs --tail 200 "$name"
      return 1
    fi
    if docker exec "$name" node -e \
      'fetch("http://127.0.0.1:3001/api/health").then(function(r){process.exit(r.ok?0:1)}).catch(function(){process.exit(1)})' \
      2>/dev/null; then
      return 0
    fi
    attempts=$((attempts - 1))
    sleep 2
  done
  docker logs --tail 200 "$name"
  return 1
}

wait_for_health 180
docker logs "$name" 2>&1 | grep -q "Building client + server"
docker exec "$name" node -e \
  'fetch("https://example.com").then(function(r){process.exit(r.ok?0:1)}).catch(function(){process.exit(1)})'

restart_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)
docker restart "$name" >/dev/null
wait_for_health 90
docker logs --since "$restart_at" "$name" 2>&1 | grep -q "Reusing existing build"

echo "self-host cold-start and cached-restart smoke: PASS"
