---
name: rhino-origin
description: Use when working in the rhino-origin repository (Rhino Automotive Glass "Sistema de Formatos de Origen", origin sheets / hojas de origen) - changing the sheet wizard or a step (Preparación, Diseño, Corte, Pulido, Barrenos, Marca, Serigrafía, Templado, Observaciones), the sheet summary or its PDF download, accepted design file types, the origin_sheets or diseno_files tables, RLS policies, triggers or migrations on the Supabase project shared by every Rhino app (including applying or recording one in production), design-file uploads to the private Vercel Blob store, roles and permissions, the abandoned-upload sweep, Playwright e2e tests, the local demo or docs screenshots, or merging a PR that deploys to production; or debugging saves that silently change nothing, verification that resets, files that will not open or upload, or 401/403/503 answers from /api/upload or /api/products/search, or production pages that hang or load slowly.
---

# Rhino Origin

Next.js 16 app where Rhino Automotive Glass records origin sheets: the
manufacturing spec of one glass part. Editors create sheets in a nine-step
wizard, QA verifies them, every role reads them. UI text is Spanish; code and
docs are English.

Production: `https://origin.app.rhinoautoglass.mx` (Vercel project
`brilliantai/rhino-origin`; `rhino-origin.vercel.app` redirects there).
Shared Supabase project: *Rhino Product Codes*, ref `uzgomevojvzdzfunjhdr`.

**Core principle: the database decides.** Every read and write runs as the
signed-in user under RLS and triggers in a Supabase project that **every Rhino
app shares** (production data, other apps' tables). The screen and API checks
are convenience; RLS is the rule. No service-role key exists in this app.

Deeper docs: `docs/architecture.md` (diagrams, data model, permissions, file
lifecycle), `docs/authentication.md`, `docs/user-guide.md`,
`supabase/migrations/README.md`.

## Hard rules

| Never | Instead |
| --- | --- |
| Write to the shared Supabase project (SQL, `db push`, dashboard) without the user's explicit go-ahead | Migrations follow `supabase/migrations/README.md`; test them on the local e2e database first |
| Add `SUPABASE_SERVICE_ROLE_KEY` or bypass RLS | Run as the user; widen a policy in a migration if a role truly needs more |
| Point tests, demo or seeds at production or the `rhino-origin-design` store | Local Supabase (`npm run e2e:db` / `demo:db`); Blob tests use `rhino-origin-e2e` only |
| Print or commit tokens (`DESIGN_READ_WRITE_TOKEN`, `E2E_BLOB_READ_WRITE_TOKEN`, `NPM_TOKEN`, keys) | Refer to them by name |
| Edit sign-in pages, `/auth/callback` or session code by hand | They come from `@rhino-automotive-glass/auth-ui`; use the `rhino-auth-ui` skill |
| Change shared Supabase settings (Auth, email templates, Site URL) for Origin alone | They affect every Rhino app; report and ask |

## Map

| Path | What |
| --- | --- |
| `src/app/page.tsx` | Create/edit sheet: header + wizard. Read-only roles see *Acceso de Solo Lectura* |
| `src/app/hojas-origen/page.tsx` | List, summary, PDF download, edit, delete, QA verify (browser → Supabase directly) |
| `src/app/(auth)/`, `src/app/account/` | auth-ui pages: `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/account/password`. `/auth/*` is only the callback |
| `src/components/wizard/` | `FormDataContext` (form and upload state), `drafts.ts` (account and tab isolation), `WizardContext` (step order), `WizardNavigation` (builds sheet JSON), `ReviewModal` (saves once: `saveLocked` ref), `SheetSummary` (renders `summary.ts`) |
| `src/components/steps/<Name>Step.tsx` | One component per step |
| `src/types/originSheet.ts` | Saved JSON shape of a sheet |
| `src/lib/originSheet/` | `normalize.ts` reads older JSON for the list, summary and editor (keep unknown applicability distinct from `false`; QA updates use raw JSON). `summary.ts` builds the summary lines for review, list and PDF. `downloadPdf.ts`: jsPDF, imported only on click |
| `src/app/api/upload/*` | Blob token (`POST /api/upload`), record (`/complete`), `GET`/`DELETE /<id>`, sweep (`/cleanup`) |
| `src/lib/upload/` | `validation.ts` (accepted extensions, MIME types, size), `paths.ts` (owner prefix), `cleanup.ts` (sweep), `discard.ts`, `uploader.ts`, `store.ts` (store token) |
| `src/lib/rbac/permissions.ts` | Screen permissions per role; unknown role → viewer |
| `src/app/lib/auth/hierarchy.ts` | `getHierarchyLevel()`, `EDITOR_LEVEL` 60, `ADMIN_LEVEL` 80 for API routes |
| `src/proxy.ts` | Next 16 proxy (not `middleware.ts`): auth-ui session refresh + redirects |
| `next.config.ts` | CSP and security headers; sandbox CSP for file downloads |
| `supabase/migrations/` | Origin's tables, policies, triggers |
| `supabase/e2e/seed.sql`, `supabase/demo/seed.sql` | Local test users (`e2e-*@example.test`) / demo users and sheets (`*@demo.test`) |
| `e2e/*.spec.ts`, `e2e/docs/*.shots.ts` | Playwright tests / docs screenshots |

## Data and permissions

- `origin_sheets`: `id` text `os_<ms>_<rand>`, `user_id`, `rhino_code`,
  `descripcion`, `clave_externa`, `revision` uuid, `data` jsonb, timestamps. `data` =
  `metadata` {`creadoPor`, `fechaGuardado`, `fechaFormateada`,
  `verificadoPor`} + `Preparacion`, `Diseno` {`archivos`[]}, `Corte`,
  `Pulido`, `Barrenos`, `Marca`, `Serigrafia`, `Templado`, `Observaciones`.
- `diseno_files`: `id` uuid, nullable `user_id`, immutable `storage_owner_id`, `blob_pathname`
  (`diseno/<uploader id>/<name>`, enforced by a check constraint), `blob_url`,
  `filename`, `file_size`, `content_type`, `file_type` (`image|text|cad|pdf`).
- Sheet → files link is **only** `data.Diseno.archivos[].id`; no foreign key.
  Before deleting a file, check no saved sheet contains it:
  `.contains("data", { Diseno: { archivos: [{ id }] } })`.
- Levels from `public.current_user_hierarchy_level()`: no role 0, viewer ≥10,
  QA 50–59, editor 60, admin ≥80.

| | Read | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| `origin_sheets` | ≥10 | ≥60, own `user_id` | own ≥60; QA (50–59) `verificadoPor` only; any ≥80 | own ≥60; any ≥80 |
| `diseno_files` | uploader, or ≥80 | ≥60, own | — | uploader ≥60; any ≥80 |

Trigger `origin_sheets` guard (`20261216064205_…verify_guard.sql`): insert
sets `creadoPor` = JWT email and `verificadoPor` = null; `user_id` and
`creadoPor` stay fixed on user edits. An update changing only `verificadoPor` is a
verification (QA or ≥80; verifier forced to the signed-in email); any other
update clears `verificadoPor`. Require the displayed `revision` on every
edit and verification, including the final UPDATE. The revision trigger
runs after the guard. A conflict must keep the draft and skip file cleanup.

`diseno_files.storage_owner_id` (`20261218151611_…`) keeps the uploader's
UUID. Account deletion clears `user_id`. RLS then allows
only admins to read the file. Check its path against `storage_owner_id`,
never an identity inferred from the path. Unknown legacy owners stay blocked.

## Gotchas

| Symptom | Cause | Do |
| --- | --- | --- |
| Sheet deletion returns 409 / 23503 (`tasks_origin_sheet_id_fkey`) | A Rhino Plan task still references the sheet, even if completed | Have an administrator review the links. Keep the sheet and files intact on conflict. |
| Save/delete "succeeds" but nothing changed | RLS turns forbidden UPDATE/DELETE into **0 rows, no error** | `.select("id")` and treat 0 rows as failure (as `ReviewModal` does) |
| Verification disappears after an edit | Trigger clears it on any non-verify update | Intended; don't work around it |
| `Verify an origin sheet in its own update…` | Edit and verify in one update | Two updates |
| Token issuance or file read returns 503, completion returns 500 | No `DESIGN_READ_WRITE_TOKEN` | For local tests or demo use only the e2e store. `e2e/blob-store.ts` accepts a wrapped token, `scripts/demo.sh` expects a bare one. |
| 403 from `POST /api/upload`, `/complete`, `/cleanup` or `DELETE /api/upload/<id>` | Level < 60 (QA, viewer, no role) | Intended |
| Thumbnail 404 for another user's file | `diseno_files` SELECT is uploader or admin only | Intended; editors see others' sheets but not their files |
| Catalog search 401 locally | `/api/products/search` forwards the user's token to production Rhino Code | Typing a code also triggers search. Stub catalog requests in tests. |
| Wizard state "sticks" between runs | Account-scoped `rhino-origin-draft:<user>:<id>` snapshots, tab pointer in sessionStorage, Web Locks for open drafts | **Limpiar** clears the current draft. Ignore unscoped legacy keys |
| Starting a new sheet drops an open edit | `startDraft(userId, null)` cancels this tab’s pending edit | Intended |
| **Finalizar** disabled | Pending, failed or interrupted uploads | Wait, retry, reselect or explicitly remove them |
| Two sheets from one **Guardar** | React disables the button only after a re-render | Keep the `saveLocked` ref in `ReviewModal`; release it only on failure |
| Production hangs, then sometimes loads fast | Some ISPs drop certain Vercel edge IPs (seen: `216.198.79.1`, `64.29.17.1`); TCP never connects | `curl -w '%{remote_ip} connect=%{time_connect} ttfb=%{time_starttransfer}'`, then retry with `--resolve <host>:443:76.76.21.22`. The app answers in ~0.4 s: not an app bug |

## Recipes

**Add a field to a step** (all optional; old sheets lack it):
1. `src/types/originSheet.ts`: the saved shape. Read the field in
   `src/lib/originSheet/normalize.ts` so it survives reopening the sheet.
2. `FormDataContext.tsx`: the step's `<Step>Data` interface,
   `initialFormData`, and `mapOriginSheetToFormData` (default when missing).
3. `src/components/steps/<Step>Step.tsx`: the input (Spanish label).
4. `WizardNavigation.tsx`: copy it into the sheet JSON.
5. `src/lib/originSheet/summary.ts`: show it in review, list summaries and downloaded PDFs.
6. Optionally `supabase/demo/seed.sql`, a test in `e2e/editor.spec.ts`, and
   `npm run docs:screenshots` if the screens changed.
No migration needed: steps live in `data` jsonb.

**Add a design file type:** extension, MIME types and `getFileType` in
`src/lib/upload/validation.ts`; `FILE_TYPES` in `src/types/upload.ts`; a
migration widening `diseno_files_file_type_check`; the Diseño copy in
`DisenoStep.tsx`; `e2e/upload.spec.ts`; docs. `/api/upload` allows
`ACCEPTED_TYPES` (PDF is pinned to `application/pdf` there and in
`/complete`). Non-image files download as attachments.

**Change the database:** `supabase migration new <name>` (idempotent where
possible); `npm run e2e:db && npm run test:e2e` (applies it on top of the
production snapshot and checks invariants; CI `e2e` repeats this on the PR).
Production only **with the user's go-ahead**, per
`supabase/migrations/README.md`:
1. Inspect with `supabase db query --remote=uzgomevojvzdzfunjhdr --read-only "<sql>"`.
   Never `supabase link` this repo (`db push` would then aim at production).
   The Supabase MCP connector may not list this project; the CLI can.
2. Apply the file and its `supabase_migrations.schema_migrations` row in one
   transaction (`--yes --file <tx.sql>`), then re-check with `--read-only`.
3. Merge the code that needs it only afterwards.
4. Record it in the README's Versions table; mirror it in `rhino-catalog`.

Signed-out requests matching the proxy redirect to login (307) before route checks.

**Add an API route:** `createClient()` from `@/app/lib/supabase/server`,
`getUser()` → 401, `getHierarchyLevel()` → 403, then query as the user so
RLS applies. Never echo internal error text; log it.

## Verify before a PR

Use Node 24 and Chromium. The database loader drops the local public and
private schemas, including when invoked by demo and screenshot commands.
Use a disposable stack. Never aim it at a shared development database.

```bash
npm run lint && npm run typecheck && npm run build
npm run e2e:db && npm run test:e2e     # Docker, Supabase CLI, psql, ../rhino-product-code-description
```

CI requires jobs `check` and `e2e`. Update `docs/` and this skill when
behavior, routes, roles or tables change.

## Ship

Branch from `main`, open a PR, wait for `check` and `e2e`, then merge with a
merge commit (`gh pr merge <n> --merge --delete-branch`). **Merging to `main`
deploys production on Vercel**, so a PR's migration is applied and recorded
first.
