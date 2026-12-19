#!/usr/bin/env bash
# Ship iBoxAvail to the Oracle box: copy the source, rebuild the image, restart the
# container. Safe to re-run; the data volume and the nginx config are left alone.
set -euo pipefail

# Settings live outside the repo: copy deploy.env.example to deploy.env (untracked)
# and fill in your own host, paths and URLs.
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[ -f "$here/deploy.env" ] && . "$here/deploy.env"

HOST="${HOST:?set HOST (ssh alias or user@host) in deploy.env or the environment}"
REMOTE_DIR="${REMOTE_DIR:-/srv/iboxavail}"   # where the source is copied on the server
IMAGE="${IMAGE:-iboxavail:latest}"
CONTAINER="${CONTAINER:-iboxavail}"
PORT="${PORT:-3010}"                  # host port, bound to loopback only
BASE_PATH="${BASE_PATH:-/}"           # sub-path the reverse proxy serves the app at
AUTH_CHECK_URL="${AUTH_CHECK_URL:-}"  # empty = no session gate (see server/auth.js)
AUTH_CHECK_HOST="${AUTH_CHECK_HOST:-}"
LOGIN_URL="${LOGIN_URL:-/}"
API_TOKEN="${API_TOKEN:-}"            # empty = no token access to /api/ (see server/auth.js)

echo "→ syncing source to $HOST:$REMOTE_DIR"
ssh "$HOST" "mkdir -p '$REMOTE_DIR'"
rsync -az --delete \
  --exclude node_modules --exclude dist --exclude data --exclude .git --exclude deploy.env \
  ./ "$HOST:$REMOTE_DIR/"

# --pull fetches the newest node:22-alpine every time, so Node.js security releases reach the
# server on the next deploy instead of the copy cached when the image was first built.
echo "→ building $IMAGE (base path $BASE_PATH)"
ssh "$HOST" "cd '$REMOTE_DIR' && docker build --pull --build-arg BASE_PATH='$BASE_PATH' -t '$IMAGE' ."

# Docker would create a missing bind-mount path as root, and the container runs as
# the unprivileged "node" user (uid 1000), so make it first and hand it over.
echo "→ preparing $REMOTE_DIR/data"
ssh "$HOST" "mkdir -p '$REMOTE_DIR/data' && sudo chown -R 1000:1000 '$REMOTE_DIR/data'"

echo "→ restarting $CONTAINER on 127.0.0.1:$PORT"
# The token travels over stdin and reaches docker by name only, so its value is never in
# a command line, here or on the server.
token_flag=""
[ -n "$API_TOKEN" ] && token_flag="-e API_TOKEN"
printf '%s\n' "$API_TOKEN" | ssh "$HOST" "IFS= read -r API_TOKEN; export API_TOKEN; \
  docker rm -f '$CONTAINER' >/dev/null 2>&1 || true; \
  docker run -d --name '$CONTAINER' --restart unless-stopped \
    -p 127.0.0.1:$PORT:3000 \
    -v '$REMOTE_DIR/data':/app/data \
    -e AUTH_CHECK_URL='$AUTH_CHECK_URL' \
    -e AUTH_CHECK_HOST='$AUTH_CHECK_HOST' \
    -e LOGIN_URL='$LOGIN_URL' $token_flag \
    '$IMAGE' >/dev/null"

echo "→ waiting for the first fetch"
ssh "$HOST" "for i in \$(seq 1 60); do sleep 2; \
  curl -sf http://127.0.0.1:$PORT/healthz | grep -q '\"variants\":[1-9]' && break; done; \
  curl -s http://127.0.0.1:$PORT/healthz; echo"
echo "✓ done"
