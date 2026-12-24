#!/bin/sh
set -eu
umask 077
# Same check as run.sh: init runs celld too, and its log is the one people read.
page_size=$(getconf PAGESIZE)
if [ "$page_size" -gt 4096 ]; then
  echo "This kernel uses ${page_size}-byte memory pages; the OpenSEO runtime needs 4 KiB pages. On a Raspberry Pi 5, add kernel=kernel8.img to /boot/firmware/config.txt and reboot. See docs/SELF_HOSTING_DOCKER.md#troubleshooting." >&2
  exit 1
fi
node /opt/standalone/configure.mjs
# Nginx's site config ships in this image, so the Compose file needs no files
# beside it (platforms such as Coolify and Portainer take the file alone).
install -m 0644 /opt/standalone/nginx.conf /web-config/default.conf
ready=0
for attempt in $(seq 1 90); do
  if node /opt/standalone/storage-http.mjs bucket-ready; then ready=1; break; fi
  sleep 1
done
[ "$ready" = 1 ] || { echo 'Runtime did not start' >&2; exit 1; }
celld deploy /config/app
ready=0
for attempt in $(seq 1 90); do
  if node /opt/standalone/storage-http.mjs reload; then ready=1; break; fi
  sleep 1
done
[ "$ready" = 1 ] || { echo 'Runtime did not load the deployment' >&2; exit 1; }
# Right after a runtime restart, the bucket's node lease can still name the
# previous runtime session, which the new one rejects with a 409 until the
# lease expires. Applied migrations are skipped, so retrying is safe.
ready=0
for attempt in $(seq 1 30); do
  if celld d1 migrations apply openseo-standalone /config/app; then ready=1; break; fi
  sleep 2
done
[ "$ready" = 1 ] || { echo 'Database migrations did not apply' >&2; exit 1; }
node /opt/standalone/storage-http.mjs reload
for attempt in $(seq 1 90); do
  if node /opt/standalone/storage-http.mjs health; then
    echo 'OpenSEO initialized and ready.'
    exit 0
  fi
  sleep 1
done
echo 'OpenSEO did not become ready; inspect runtime logs.' >&2
exit 1
