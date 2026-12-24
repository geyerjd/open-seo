#!/bin/sh
set -eu

image=${1:-local/security-standalone:scan}
suffix=$$
network="openseo-smoke-$suffix"
storage="openseo-storage-$suffix"
runtime="openseo-runtime-$suffix"
config_volume="openseo-config-$suffix"
data_volume="openseo-data-$suffix"
web_volume="openseo-web-$suffix"
storage_image="rustfs/rustfs:1.0.3@sha256:9ca9559533b537d10482fe923288b676ad08f92a7069d9a17327fbae3cab688b"
storage_auth_value=$(printf '%s%s%s' 'smoke' '-' '0123456789')

cleanup() {
  docker rm -f "$runtime" "$storage" >/dev/null 2>&1 || true
  docker volume rm "$config_volume" "$data_volume" "$web_volume" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

docker network create "$network" >/dev/null
docker run -d --name "$storage" --network "$network" \
  -e RUSTFS_ACCESS_KEY=smoke-access \
  -e RUSTFS_SECRET_KEY="$storage_auth_value" \
  "$storage_image" >/dev/null

ready=0
for _attempt in $(seq 1 30); do
  if docker exec "$storage" sh -lc \
    'curl -fsS http://127.0.0.1:9000/health >/dev/null' 2>/dev/null; then
    ready=1
    break
  fi
  sleep 1
done
[ "$ready" = 1 ] || {
  docker logs "$storage"
  exit 1
}

docker run -d --name "$runtime" --network "$network" \
  -e CELLD_BUCKET=openseo \
  -e S3_ENDPOINT="http://$storage:9000" \
  -e AWS_REGION=us-east-1 \
  -e AWS_ACCESS_KEY_ID=smoke-access \
  -e AWS_SECRET_ACCESS_KEY="$storage_auth_value" \
  -v "$data_volume:/data" \
  -v "$config_volume:/config:ro" \
  "$image" >/dev/null
sleep 4
[ "$(docker inspect -f '{{.State.Running}}' "$runtime")" = true ] || {
  docker logs "$runtime"
  exit 1
}

docker run --rm --network "container:$runtime" \
  -e CELLD_BUCKET=openseo \
  -e S3_ENDPOINT="http://$storage:9000" \
  -e AWS_REGION=us-east-1 \
  -e AWS_ACCESS_KEY_ID=smoke-access \
  -e AWS_SECRET_ACCESS_KEY="$storage_auth_value" \
  -e AUTH_MODE=local_noauth \
  -e BETTER_AUTH_URL=http://localhost:3001 \
  -v "$config_volume:/config" \
  -v "$web_volume:/web-config" \
  --entrypoint sh "$image" /opt/standalone/init.sh

docker exec "$runtime" node /opt/standalone/storage-http.mjs health
docker exec "$runtime" node -e \
  'fetch("https://example.com").then(function(r){process.exit(r.ok?0:1)}).catch(function(){process.exit(1)})'
test "$(docker exec "$runtime" celld --version)" = "celld 0.5.1"

echo "standalone container smoke: PASS"
