# Rhino Origin migrations

Rhino Origin has no database of its own. Its tables (`origin_sheets`,
`diseno_files`) live in the Supabase project that every Rhino app shares
("Rhino Product Codes"), next to the other apps' tables.

## How a migration is applied

Do not run `supabase db push` or `supabase db reset` against the shared
project from this repo: its migration history holds every app's migrations,
and this folder has only Origin's.

1. Create the file with `supabase migration new <name>` (14-digit version).
2. Test it on the local e2e database: `npm run e2e:db` loads the production
   snapshot and applies every migration not listed in
   `supabase/e2e/migrations-in-baseline.txt` (so the new one too), then checks
   the security invariants; `npm run test:e2e` runs the signed-in flows on top.
   CI does both on every pull request (job `e2e`). Do not add the new file to
   `migrations-in-baseline.txt`.
3. Apply it to the shared project in one transaction, and in the same
   transaction record it in `supabase_migrations.schema_migrations` with
   `version` = the file's version and `name` = `rhino_origin_<name>`.
4. Copy the file to `rhino-catalog/supabase/migrations/` as
   `<version>_rhino_origin_<name>.sql`. That folder mirrors the shared
   history.

## Versions

| File | In the shared history |
| --- | --- |
| `20250201000000_create_diseno_files.sql` | No: applied by hand before the history was kept |
| `20260203000000_create_origin_sheets.sql` | No: same |
| `20260209000000_update_origin_sheets_rls.sql` | No: same |
| `20260919145851_keep_sheets_and_files_on_user_delete.sql` | `rhino_origin_20260919_keep_sheets_and_files_on_user_delete` |
| `20260919154731_018_no_role_no_access_origin_sheets.sql` | Part of `018_no_role_no_access` (Rhino Access) |
| `20261216063703_diseno_files_owner_prefix.sql` | `rhino_origin_diseno_files_owner_prefix` |
| `20261216064205_origin_sheets_update_and_verify_guard.sql` | `rhino_origin_origin_sheets_update_and_verify_guard` |
| `20261216155249_drop_diseno_files_order_code.sql` | `rhino_origin_drop_diseno_files_order_code` |
| `20261217185957_origin_sheets_rls_initplan.sql` | `rhino_origin_origin_sheets_rls_initplan` |
| `20261217193329_merge_permissive_policies.sql` | `rhino_origin_merge_permissive_policies` |

The first four files were named with 8-digit dates until 2026-12-16; they
were renamed to 14-digit versions (the recorded version where there is one).
Comments in older files may still use the old names.

## Pending deployment

Apply `20261218151611_origin_sheet_revision_and_file_owner.sql` before
deploying the corresponding app code. This adds server-managed sheet
revisions and retains the UUID needed to check an upload path after account
deletion. No RLS policy changes. Existing files with an unknown uploader or
legacy paths require independent ownership evidence before recovery.

Before rollout, ask editors to finish drafts in the old UI. Unscoped drafts
cannot be assigned safely to an account. Reload open app tabs after deployment
so old clients stop sending unversioned writes.
