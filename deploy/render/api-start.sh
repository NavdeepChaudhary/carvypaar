#!/bin/sh
# Start the CarVypaar API on Render: migrate, then serve on $PORT.
set -eu

# Photo URLs point straight at this service (RENDER_EXTERNAL_URL, e.g. https://carvypaar-api.onrender.com).
export PUBLIC_BASE_URL="${PUBLIC_BASE_URL:-${RENDER_EXTERNAL_URL:-http://localhost:${PORT:-10000}}}"

if [ -z "${CLOUDINARY_URL:-}" ]; then
  echo "WARNING: CLOUDINARY_URL isn't set, so uploaded photos will be LOST on the next deploy or restart." >&2
fi

# Free, non-expiring database (Supabase). The first start copies everything over from DATABASE_URL.
if [ -n "${SUPABASE_DATABASE_URL:-}" ]; then
  python -m app.db.move
  export DATABASE_URL="$SUPABASE_DATABASE_URL"
fi

echo "Applying database migrations..."
alembic upgrade head

# Free Render instances have no shell, so the first admin can be created from env vars.
# Idempotent: an existing account is only (re)promoted to admin; its password is never changed.
if [ -n "${BOOTSTRAP_ADMIN_EMAIL:-}" ] && [ -n "${BOOTSTRAP_ADMIN_PASSWORD:-}" ]; then
  python -m app.cli create-admin --email "$BOOTSTRAP_ADMIN_EMAIL" --name "${BOOTSTRAP_ADMIN_NAME:-Administrator}"     --password "$BOOTSTRAP_ADMIN_PASSWORD" || echo "Admin bootstrap skipped (see error above)" >&2
fi

exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-10000}" \
  --proxy-headers --no-server-header --workers "${WEB_CONCURRENCY:-1}"
