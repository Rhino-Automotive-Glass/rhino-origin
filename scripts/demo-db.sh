#!/usr/bin/env bash
# Loads the local demo database: the e2e database (production schema
# snapshot, Origin migrations, e2e test users; see scripts/e2e-db.sh) plus
# supabase/demo/seed.sql (demo accounts and sample sheets). LOCAL only:
# e2e-db.sh refuses any database that is not on localhost.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

bash scripts/e2e-db.sh

DB_URL="$(supabase status -o env | sed -n 's/^DB_URL="\(.*\)"$/\1/p')"
case "$DB_URL" in
  postgresql://*@127.0.0.1:*|postgresql://*@localhost:*) ;;
  *) echo "[demo-db] ERROR: refusing to load into non-local database" >&2; exit 1 ;;
esac

echo "[demo-db] Loading demo accounts and sample sheets"
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f supabase/demo/seed.sql
echo "[demo-db] Ready: $(psql "$DB_URL" -X -At -c "SELECT count(*) FROM public.origin_sheets") sample sheet(s); demo password: demo-local-password"
