#!/usr/bin/env bash
set -euo pipefail

# Only inside the ephemeral privileged Linux job. The tests dynamically bind
# 127.0.0.1 and must share dockerd's network namespace.
test "${GITLAB_CI:-}" = true
test ! -S /var/run/docker.sock
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y --no-install-recommends docker.io util-linux
npx --no-install playwright install --with-deps chrome
command -v script
google-chrome --version

export DOCKER_HOST=unix:///tmp/clickmenu-docker.sock
unset DOCKER_CONTEXT DOCKER_TLS_VERIFY DOCKER_CERT_PATH
# The hosted runner can supply DOCKER_DRIVER=overlay2, overriding daemon flags.
export DOCKER_DRIVER=vfs
dockerd --host="$DOCKER_HOST" --storage-driver=vfs --log-level=error &
daemon=$!
trap 'kill "$daemon" 2>/dev/null || true; wait "$daemon" || true' EXIT
for attempt in {1..60}; do
  if docker info >/dev/null 2>&1; then break; fi
  kill -0 "$daemon"
  sleep 1
done
docker version
docker pull postgres:17

for suite in tracking-recovery transactions dine-in-orders catalog-review image-lifecycle schema; do
  npm run "test:integration:$suite"
done
test -z "$(docker ps -aq)"
