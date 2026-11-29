#!/usr/bin/env bash
# scripts/deploy-production.sh
#
# Deploys committed Prisma migrations to the PRODUCTION database via an SSH tunnel.
# Uses the direct connection (DIRECT_URL) for prisma migrate deploy.
#
# Requires confirmation before proceeding (production safety).
# Requires: DIRECT_URL in your environment (for the password).
#           PRODUCTION_DB_CONTAINER env var to override the container ID.
set -euo pipefail

# The target-specific file is authoritative. This prevents a previously
# sourced staging DIRECT_URL from being used against production.
if [ -f cool_prod.env ]; then
  set -a
  . ./cool_prod.env
  set +a
elif [ -z "${DIRECT_URL:-}" ] && [ -z "${DIRECT_URL_PROD:-}" ] && [ -f .env ]; then
  set -a
  . .env
  set +a
fi

SSH_HOST="ubuntu@100.114.43.64"
SSH_KEY="${HOME}/.ssh/scholarbase_oracle"
LOCAL_PORT="${PRISMA_TUNNEL_PORT:-}"

# Production container ID — override via env var if different
DB_CONTAINER="${PRODUCTION_DB_CONTAINER:-supabase-db-wymwfhtdtx1numd0ulns7fx8}"

TUNNEL_PID=""
TUNNEL_LOG=""

cleanup() {
  echo ""
  echo "Stopping SSH tunnel..."
  if [ -n "$TUNNEL_PID" ]; then kill "$TUNNEL_PID" 2>/dev/null || true; fi
  if [ -n "$TUNNEL_LOG" ]; then rm -f "$TUNNEL_LOG"; fi
}
trap cleanup EXIT INT TERM

# Validate SSH key
if [ ! -f "$SSH_KEY" ]; then
  echo "ERROR: SSH key not found at $SSH_KEY"
  exit 1
fi

# Validate DIRECT_URL_PROD first, fall back to DIRECT_URL
if [ -n "${DIRECT_URL_PROD:-}" ]; then
  DIRECT_URL_VAR="DIRECT_URL_PROD"
elif [ -n "${DIRECT_URL:-}" ]; then
  DIRECT_URL_VAR="DIRECT_URL"
else
  echo "ERROR: DIRECT_URL_PROD or DIRECT_URL environment variable is required."
  echo "  Example: export DIRECT_URL_PROD='postgresql://postgres:PASSWORD@HOST:PORT/dbname'"
  exit 1
fi

DIRECT_URL="${!DIRECT_URL_VAR}"

# Extract password from the selected DIRECT_URL
DB_PASSWORD=$(echo "$DIRECT_URL" | sed -E 's/postgresql:\/\/postgres:([^@]+)@.*/\1/')

if [ -z "$DB_PASSWORD" ]; then
  echo "ERROR: Could not extract password from $DIRECT_URL_VAR."
  exit 1
fi

echo "============================================="
echo "  Deploy Prisma migrations to PRODUCTION"
echo "============================================="
echo ""
echo "  WARNING: This will modify the production database."
echo "  Make sure migrations are committed and reviewed."
echo ""

# Confirmation prompt
read -r -p "Type 'yes' to confirm production deployment: " confirm
echo ""
if [ "$confirm" != "yes" ]; then
  echo "Aborted."
  exit 1
fi

# Discover database container IP (container may be on multiple Docker networks;
# take the first valid IP address found)
echo "Discovering database container IP ($DB_CONTAINER)..."
DB_IP=$(ssh -i "$SSH_KEY" -o BatchMode=yes "$SSH_HOST" \
  "sudo docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{println}}{{end}}' $DB_CONTAINER" 2>/dev/null \
  | grep -oE '([0-9]{1,3}\.){3}[0-9]{1,3}' | head -1) || true

if [ -z "$DB_IP" ]; then
  echo "ERROR: Could not discover database container IP."
  echo "  Make sure you can SSH to $SSH_HOST and the container $DB_CONTAINER is running."
  exit 1
fi
echo "  Database IP: $DB_IP"

# Pick a free port when the local app is already using the default tunnel port.
if [ -z "$LOCAL_PORT" ]; then
  for candidate_port in $(seq 15432 15442); do
    if ! (exec 3<>"/dev/tcp/127.0.0.1/${candidate_port}") 2>/dev/null; then
      LOCAL_PORT="$candidate_port"
      break
    fi
  done
fi

if [ -z "$LOCAL_PORT" ]; then
  echo "ERROR: No free local port found in 15432-15442."
  exit 1
fi

# Open SSH tunnel
echo "Opening SSH tunnel on local port $LOCAL_PORT -> $DB_IP:5432..."
TUNNEL_LOG=$(mktemp -t scholarbase-prisma-deploy.XXXXXX)
ssh -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=10 -o ServerAliveCountMax=6 \
  -i "$SSH_KEY" -L "$LOCAL_PORT:$DB_IP:5432" "$SSH_HOST" 2>"$TUNNEL_LOG" &
TUNNEL_PID=$!

# Wait for the forwarded port to accept connections. `kill -0` alone only
# proves the ssh process is alive; on a slow link the forward can still be a
# second away, which surfaces as `ECONNREFUSED 127.0.0.1:15432` from the
# failed-migration guard. Poll instead of assuming a fixed `sleep`.
tunnel_ready=0
for _ in $(seq 1 30); do
  if ! kill -0 "$TUNNEL_PID" 2>/dev/null; then
    echo "ERROR: SSH tunnel exited before it became ready."
    sed -n '1,20p' "$TUNNEL_LOG"
    exit 1
  fi
  if (exec 3<>"/dev/tcp/127.0.0.1/${LOCAL_PORT}") 2>/dev/null; then
    exec 3>&-
    tunnel_ready=1
    break
  fi
  sleep 1
done

if [ "$tunnel_ready" -ne 1 ]; then
  echo "ERROR: SSH tunnel did not accept connections on 127.0.0.1:${LOCAL_PORT} within 30s."
  sed -n '1,20p' "$TUNNEL_LOG"
  exit 1
fi

# Override DIRECT_URL to point through the tunnel
export DIRECT_URL="postgresql://postgres:${DB_PASSWORD}@127.0.0.1:${LOCAL_PORT}/postgres"

echo ""
echo "Checking for failed migrations..."
node scripts/prisma-resolve-failed-migration.mjs

if ! kill -0 "$TUNNEL_PID" 2>/dev/null; then
  echo "ERROR: SSH tunnel closed after the failed-migration check."
  sed -n '1,20p' "$TUNNEL_LOG"
  exit 1
fi

echo ""
echo "Running prisma migrate deploy..."
npx prisma migrate deploy

echo ""
echo "Verifying migration status..."
npx prisma migrate status

echo ""
echo "============================================="
echo "  Production deployment complete"
echo "============================================="
