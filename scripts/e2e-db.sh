#!/usr/bin/env bash
#
# e2e-db.sh — start a local Supabase for the e2e tests and load it.
#
# Order: production snapshot -> Origin migrations it does not contain ->
# seed (test users, one sheet) -> security invariants. Every run wipes the
# local public/private schemas first, so each test run starts the same.
#
# The snapshot, the migration runner and the security invariants come from
# rhino-product-code-description (public), which keeps the shared project's
# snapshot. Point E2E_BASELINE_DIR at a checkout of it; CI checks it out at a
# pinned commit. Default: ../rhino-product-code-description.
#
# Never touches a remote project: the database URL comes from
# `supabase status` and must be local.
#
# Requirements: Docker running, Supabase CLI, psql.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
BASELINE_DIR="${E2E_BASELINE_DIR:-$ROOT_DIR/../rhino-product-code-description}"

for bin in supabase psql docker; do
  command -v "$bin" >/dev/null 2>&1 || { echo "[e2e-db] ERROR: '$bin' not found on PATH." >&2; exit 1; }
done
for f in supabase/e2e/schema.sql scripts/e2e-apply-migrations.sh supabase/diagnostics/security-invariants.sql; do
  [ -f "$BASELINE_DIR/$f" ] || { echo "[e2e-db] ERROR: $BASELINE_DIR/$f not found. Set E2E_BASELINE_DIR to a rhino-product-code-description checkout." >&2; exit 1; }
done

# Services the tests do not use.
EXCLUDE="studio,imgproxy,mailpit,logflare,vector,supavisor,edge-runtime,postgres-meta,realtime,storage-api"
if ! supabase status >/dev/null 2>&1; then
  echo "[e2e-db] Starting local Supabase..."
  supabase start -x "$EXCLUDE"
fi

DB_URL="$(supabase status -o env | sed -n 's/^DB_URL="\(.*\)"$/\1/p')"
case "$DB_URL" in
  postgresql://*@127.0.0.1:*|postgresql://*@localhost:*) ;;
  *) echo "[e2e-db] ERROR: refusing to load into non-local database: ${DB_URL%%@*}@..." >&2; exit 1 ;;
esac

echo "[e2e-db] Resetting schemas and loading the production snapshot"
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 <<'SQL'
DROP SCHEMA IF EXISTS public CASCADE;
DROP SCHEMA IF EXISTS private CASCADE;
DELETE FROM auth.users WHERE email LIKE 'e2e-%@example.test';
CREATE SCHEMA public;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
CREATE SCHEMA private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
SQL
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$BASELINE_DIR/supabase/e2e/schema.sql" >/dev/null

echo "[e2e-db] Applying Origin migrations the snapshot does not contain"
bash "$BASELINE_DIR/scripts/e2e-apply-migrations.sh" \
  "$DB_URL" supabase/migrations supabase/e2e/migrations-in-baseline.txt

echo "[e2e-db] Seeding test users"
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f supabase/e2e/seed.sql

echo "[e2e-db] Checking security invariants"
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$BASELINE_DIR/supabase/diagnostics/security-invariants.sql"

echo "[e2e-db] Ready: $(psql "$DB_URL" -X -At -c "SELECT count(*) FROM auth.users WHERE email LIKE 'e2e-%'") test users, $(psql "$DB_URL" -X -At -c "SELECT count(*) FROM public.origin_sheets") sheet(s)"
