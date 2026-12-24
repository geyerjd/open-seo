#!/bin/sh
set -eu
# celld's Linux builds use jemalloc built for 4 KiB pages, and abort on a
# kernel with larger ones, such as a Raspberry Pi 5's (denoland/celld#298).
page_size=$(getconf PAGESIZE)
if [ "$page_size" -gt 4096 ]; then
  echo "This kernel uses ${page_size}-byte memory pages; the OpenSEO runtime needs 4 KiB pages. On a Raspberry Pi 5, add kernel=kernel8.img to /boot/firmware/config.txt and reboot. See docs/SELF_HOSTING_DOCKER.md#troubleshooting." >&2
  exit 1
fi
node /opt/standalone/storage-http.mjs create-bucket || {
  echo "Bucket initialization failed" >&2
  exit 1
}
exec celld --listen 0.0.0.0:8080 --internal-listen 127.0.0.1:8081
