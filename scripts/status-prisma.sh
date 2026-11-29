#!/usr/bin/env bash
# Check Prisma migration status for a Coolify environment through the Oracle SSH tunnel.
#
# Usage:
#   npm run status:prisma -- --staging
#   npm run status:prisma -- --production
#
# This command is read-only. It does not apply, resolve, or reset migrations.
set -euo pipefail

TARGET="${1:-}"
case "$TARGET" in
  --staging)
    ENVIRONMENT="STAGING"
    DB_CONTAINER="${STAGING_DB_CONTAINER:-supabase-db-1gzzigqz5jnyp8nsmjxzcauc}"
    ENV_FILE="cool_staging.env"
    ;;
  --production)
    ENVIRONMENT="PRODUCTION"
    DB_CONTAINER="${PRODUCTION_DB_CONTAINER:-supabase-db-wymwfhtdtx1numd0ulns7fx8}"
    ENV_FILE="cool_prod.env"
    ;;
  *)
    echo "Usage: npm run status:prisma -- --staging|--production"
    exit 2
    ;;
esac

# The target-specific file is authoritative. This prevents a previously
# sourced environment from supplying credentials for the wrong database.
if [ -f "$ENV_FILE" ]; then
  set -a
  . "./$ENV_FILE"
  set +a
elif [ -z "${DIRECT_URL:-}" ] && [ -z "${DIRECT_URL_PROD:-}" ] && [ -f .env ]; then
  set -a
  . .env
  set +a
fi

SSH_HOST="ubuntu@100.114.43.64"
SSH_KEY="${HOME}/.ssh/scholarbase_oracle"
LOCAL_PORT=""
TUNNEL_PID=""
TUNNEL_LOG=""

cleanup() {
  if [ -n "$TUNNEL_PID" ]; then
    kill "$TUNNEL_PID" 2>/dev/null || true
  fi
  if [ -n "$TUNNEL_LOG" ]; then
    rm -f "$TUNNEL_LOG"
  fi
}
trap cleanup EXIT INT TERM

if [ ! -f "$SSH_KEY" ]; then
  echo "ERROR: SSH key not found at $SSH_KEY"
  exit 1
fi

if [ "$ENVIRONMENT" = "PRODUCTION" ] && [ -n "${DIRECT_URL_PROD:-}" ]; then
  SOURCE_URL="$DIRECT_URL_PROD"
else
  SOURCE_URL="${DIRECT_URL:-}"
fi

if [ -z "$SOURCE_URL" ]; then
  echo "ERROR: No database connection string found for $ENVIRONMENT."
  echo "  Set DIRECT_URL (or DIRECT_URL_PROD for production), or provide $ENV_FILE."
  exit 1
fi

# Extract only the password. The host is deliberately replaced by the local tunnel.
DB_PASSWORD=$(printf '%s' "$SOURCE_URL" | sed -E 's#postgresql://postgres(\.[^:]*)?:([^@]+)@.*#\2#')
if [ -z "$DB_PASSWORD" ] || [ "$DB_PASSWORD" = "$SOURCE_URL" ]; then
  echo "ERROR: Could not extract the database password from the configured connection string."
  exit 1
fi

echo "Checking Prisma migration status for $ENVIRONMENT..."
echo "Discovering database container IP..."
DB_IP=$(ssh -i "$SSH_KEY" -o BatchMode=yes "$SSH_HOST" \
  "sudo docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{println}}{{end}}' $DB_CONTAINER" 2>/dev/null \
  | grep -oE '([0-9]{1,3}\.){3}[0-9]{1,3}' | head -1) || true

if [ -z "$DB_IP" ]; then
  echo "ERROR: Could not discover the $ENVIRONMENT database container IP."
  echo "  Container: $DB_CONTAINER"
  exit 1
fi

# Avoid colliding with the local-development tunnel or another status check.
for candidate_port in $(seq 15432 15442); do
  if ! (exec 3<>"/dev/tcp/127.0.0.1/${candidate_port}") 2>/dev/null; then
    LOCAL_PORT="$candidate_port"
    break
  fi
done

if [ -z "$LOCAL_PORT" ]; then
  echo "ERROR: No free local port found in 15432-15442."
  exit 1
fi

echo "Opening SSH tunnel on local port $LOCAL_PORT..."
TUNNEL_LOG=$(mktemp -t scholarbase-prisma-status.XXXXXX)
ssh -N -o ExitOnForwardFailure=yes -i "$SSH_KEY" \
  -L "$LOCAL_PORT:$DB_IP:5432" "$SSH_HOST" 2>"$TUNNEL_LOG" &
TUNNEL_PID=$!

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

export DIRECT_URL="postgresql://postgres:${DB_PASSWORD}@127.0.0.1:${LOCAL_PORT}/postgres"
npx prisma migrate status
