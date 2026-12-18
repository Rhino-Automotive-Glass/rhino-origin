#!/usr/bin/env bash
# Runs Rhino Origin locally with demo data, for walkthroughs and demo videos:
# loads the demo database (scripts/demo-db.sh), then starts the app at
# http://localhost:3300 against it. Never touches production.
#
# Design-file uploads need a Blob store. Set E2E_BLOB_READ_WRITE_TOKEN (the
# CI-only rhino-origin-e2e store) to enable them; without it, uploads fail
# with "File storage is not configured". A production store token in the
# shell or in .env.local is never used.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

bash scripts/demo-db.sh

eval "$(supabase status -o env | sed -n -E 's/^(API_URL|ANON_KEY)=/DEMO_\1=/p')"
case "$DEMO_API_URL" in
  http://127.0.0.1:*|http://localhost:*) ;;
  *) echo "[demo] ERROR: local Supabase URL expected, got $DEMO_API_URL" >&2; exit 1 ;;
esac

export NEXT_PUBLIC_SUPABASE_URL="$DEMO_API_URL"
export NEXT_PUBLIC_SUPABASE_ANON_KEY="$DEMO_ANON_KEY"

# Only the e2e store, and only when its token is given. An empty value also
# keeps Next.js from loading a store token from .env.local.
export DESIGN_READ_WRITE_TOKEN=""
if [ -n "${E2E_BLOB_READ_WRITE_TOKEN:-}" ]; then
  store="$(printf '%s' "$E2E_BLOB_READ_WRITE_TOKEN" | cut -d_ -f4 | tr '[:upper:]' '[:lower:]')"
  if [ "${E2E_BLOB_READ_WRITE_TOKEN#vercel_blob_rw_}" = "$E2E_BLOB_READ_WRITE_TOKEN" ] || [ "$store" != "rrn1pcmemfpiptxy" ]; then
    echo "[demo] ERROR: E2E_BLOB_READ_WRITE_TOKEN is not the rhino-origin-e2e store's token" >&2
    exit 1
  fi
  export DESIGN_READ_WRITE_TOKEN="$E2E_BLOB_READ_WRITE_TOKEN"
  echo "[demo] Uploads on: rhino-origin-e2e store"
else
  echo "[demo] Uploads off (no E2E_BLOB_READ_WRITE_TOKEN)"
fi

cat <<'MSG'
[demo] Open http://localhost:3300 and sign in (password: demo-local-password):
         ana.garcia@demo.test     editor
         luis.martinez@demo.test  editor
         carmen.qa@demo.test      QA
         admin@demo.test          admin
         consulta@demo.test       viewer
       Stop with Ctrl+C, then `supabase stop` to stop the database.
MSG

exec npx next dev --port 3300
