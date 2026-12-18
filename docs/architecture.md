# Rhino Origin architecture

How the app is built, where its data lives, and who may do what. For using
the app, see the [user guide](user-guide.md); for sign-in details, see
[authentication.md](authentication.md).

## The pieces

```mermaid
flowchart LR
  user["Browser<br/>(editor, QA, viewer)"]
  subgraph vercel["Vercel (team brilliantai)"]
    app["rhino-origin<br/>Next.js 16 app"]
    blob[("Blob store<br/>rhino-origin-design<br/>(private)")]
  end
  subgraph supabase["Supabase: shared project Rhino Product Codes"]
    auth["Auth<br/>(one sign-in for every Rhino app)"]
    db[("Postgres<br/>origin_sheets, diseno_files<br/>+ roles from Rhino Access")]
  end
  code["Rhino Code<br/>code.app.rhinoautoglass.mx"]

  user -- "pages, /api/*" --> app
  user -- "sheets: supabase-js, RLS" --> db
  user -- "file bytes (upload token)" --> blob
  app -- "session, RLS as the user" --> db
  app -- "read, delete" --> blob
  app -- "product search, user's token" --> code
  user -. "sign-in" .-> auth
```

- **The app** runs on Vercel (production at `origin.app.rhinoautoglass.mx`,
  a preview per pull request). It has no database of its own.
- **Supabase** is one project shared by every Rhino app (Access, Code,
  Catalog, Plan, Stock, Origin). Origin owns two tables in it; users and roles
  belong to Rhino Access. Every query runs as the signed-in user, under row
  level security (RLS). The app holds no service key.
- **Vercel Blob** holds the design files in a private store. The private URL
  in sheet metadata cannot serve bytes on its own. Files are read through
  `GET /api/upload/<id>`.
- **Rhino Code** owns the product catalog. `/api/products/search` forwards the
  search with the user's own access token.

## Code map

| Path | What it is |
| --- | --- |
| `src/proxy.ts` | Session refresh and sign-in redirects (from `@rhino-automotive-glass/auth-ui`) |
| `src/app/page.tsx` | New or edited sheet: header plus the step wizard |
| `src/app/hojas-origen/page.tsx` | Sheet list: view, edit, delete, QA verify |
| `src/app/(auth)/*`, `src/app/auth/callback` | Sign-in pages and the email-link callback (package screens) |
| `src/app/account/password` | Change password |
| `src/app/api/upload/route.ts` | `POST`: Blob client-upload tokens, editor and above |
| `src/app/api/upload/complete/route.ts` | `POST`: records an uploaded blob in `diseno_files` |
| `src/app/api/upload/[id]/route.ts` | `GET` streams a file; `DELETE` removes it unless a sheet links to it |
| `src/app/api/upload/cleanup/route.ts` | `POST`: the daily abandoned-upload sweep |
| `src/app/api/products/search/route.ts` | Catalog search, proxied to Rhino Code |
| `src/components/wizard/` | Wizard state (`FormDataContext`, `WizardContext`), navigation, review modal, summary |
| `src/components/steps/` | One component per step |
| `src/lib/upload/` | Upload client, path rules, discard and sweep helpers, store token |
| `src/lib/rbac/`, `src/app/lib/auth/` | Role permissions for the screen; hierarchy levels for API routes |
| `src/types/originSheet.ts` | The sheet's JSON shape |
| `supabase/migrations/` | Origin's tables, policies and triggers ([process](../supabase/migrations/README.md)) |
| `e2e/` | Playwright tests; `e2e/docs/` takes the screenshots in `docs/images/` |
| `scripts/` | Local database for tests (`e2e-db.sh`) and the demo (`demo-db.sh`, `demo.sh`) |

## Data model

```mermaid
erDiagram
  AUTH_USERS ||--o{ ORIGIN_SHEETS : "creates (user_id)"
  AUTH_USERS ||--o{ DISENO_FILES : "uploads (user_id)"
  ORIGIN_SHEETS }o..o{ DISENO_FILES : "data.Diseno.archivos[].id"

  ORIGIN_SHEETS {
    text id PK "os_<ms>_<random>"
    uuid revision "rotated on every write"
    uuid user_id FK "creator; null once the user is deleted"
    text rhino_code
    text descripcion
    text clave_externa
    jsonb data "the whole sheet, see below"
    timestamptz created_at
    timestamptz updated_at
  }
  DISENO_FILES {
    uuid id PK
    uuid user_id FK "nullable uploader"
    uuid storage_owner_id "original uploader for pathname validation"
    text blob_pathname "diseno/<uploader id>/<name>"
    text blob_url
    text filename
    bigint file_size
    text content_type
    text file_type "image | text | cad"
    timestamptz created_at
  }
```

`origin_sheets.data` holds the sheet as the wizard builds it
(`src/types/originSheet.ts`): `metadata` (`creadoPor`, `fechaGuardado`,
`fechaFormateada`, `verificadoPor`), then one object per step: `Preparacion`,
`Diseno` (`archivos`: id, name, type and size of each file), `Corte`,
`Pulido`, `Barrenos`, `Marca`, `Serigrafia`, `Templado`, `Observaciones`. The
code, description and external key live in their own columns, not in `data`.

`src/lib/originSheet/normalize.ts` reads the stored JSON for the list,
summary and edit form. Older sheets may omit metadata, whole steps or
nested fields. The summary distinguishes unknown applicability from an
explicit `false`. Viewing a sheet leaves its JSON untouched. QA verification
uses the original JSON so it also preserves fields the client does not know.

The link from a sheet to its files is only that JSON list: there is no
foreign key. Code that deletes files first checks that no saved sheet still
lists them (`data @> {"Diseno":{"archivos":[{"id":…}]}}`).

Deleting a user keeps their sheets and files (`user_id` becomes null).
The database stamps `diseno_files.storage_owner_id` at insert and preserves
it through account deletion. RLS still controls access through `user_id`.
Admins can read retained files when the path matches the original UUID.
Pre-migration rows with no provable uploader or no owner prefix stay blocked.

## Who may do what

Four layers check permissions; the database is the one that counts.

| Layer | Where | Checks |
| --- | --- | --- |
| Proxy | `src/proxy.ts` | Signed in, or redirected to `/login` |
| Screen | `src/lib/rbac/permissions.ts` | Hides buttons a role can't use. Unknown roles get viewer permissions |
| API routes | `getHierarchyLevel()` in `src/app/lib/auth/hierarchy.ts` | Upload, record, delete and sweep need level 60 (editor); the sweep covers everyone's files from 80 (admin) |
| Database | RLS policies and triggers in `supabase/migrations/` | Final word on every read and write |

The level comes from `public.current_user_hierarchy_level()`, from the role
Rhino Access gave the user: viewer 10 and up, QA 50–59, editor 60, admin 80
and up. Without a role it is 0, and RLS shows nothing.

| Table | Read | Create | Change | Delete |
| --- | --- | --- | --- | --- |
| `origin_sheets` | Level 10 and up (any role) | Editor and above, as themselves | Own sheets (editor), every sheet (admin); QA only `verificadoPor` | Own (editor), any (admin) |
| `diseno_files` | Uploader, or admin | Editor and above, own rows | — | Uploader if editor and above, or admin |

A trigger on `origin_sheets` (`20261216064205_origin_sheets_update_and_verify_guard.sql`)
also keeps the sheet honest whatever the browser sends:

- `creadoPor` and `user_id` are set by the database and can't change.
- Verifying is an update that changes only `verificadoPor`, by QA or admins,
  and the verifier written is always the signed-in user's email.
- Any other change clears `verificadoPor`: an edited sheet needs verifying
  again. QA can't make any other change.

Design files are private to their uploader and admins. A blob's pathname
always starts with `diseno/<uploader id>/`: upload tokens are issued only for
that prefix, and a check constraint on `diseno_files` requires it.

## Saving a sheet

The wizard waits for the signed-in editor. It stores the form, step, edit
target, revision and original file IDs in one account-scoped localStorage
record per draft. Session storage selects the active draft in each tab.
Web Locks keep the same draft from opening in two tabs. A fresh tab can
recover the most recently saved available draft for that user. Old drafts
without an account association are never adopted. These keys isolate app
state, but anyone with access to the browser profile can inspect local data.

The wizard registers each upload batch before starting it. Pending and
failed files block review. Reloading retains interrupted filenames until
the user uploads them again or explicitly discards them.

- **New sheet** — insert with id `os_<Date.now()>_<random>`.
- **Edit** — `ReviewModal` writes the reviewed ID and requires the draft's
  original revision. Only a successful update clears that draft and discards
  removed files.
- **QA** — verification and unverification require the displayed revision on
  both read and update. On conflict the reviewer must reload and review again.

The database assigns a new UUID revision on every write after the verification
guard runs. No client timestamp is used for conflict detection. Apply
`20261218151611_origin_sheet_revision_and_file_owner.sql` before deployment.

## A design file's life

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant A as Origin API
  participant V as Blob store
  participant D as Postgres (RLS)

  B->>A: POST /api/upload (file name)
  A->>D: hierarchy level ≥ 60?
  A-->>B: upload token for diseno/<user id>/ only
  B->>V: upload bytes (direct, up to 100 MB)
  B->>A: POST /api/upload/complete (pathname)
  A->>V: head: size and type come from the store
  A->>D: insert diseno_files row
  Note over B: file id stays in the draft until the sheet is saved

  B->>A: GET /api/upload/<id>
  A->>D: select row (uploader or admin)
  A->>V: get blob (store token)
  A-->>B: stream; images inline, others as download, sandbox CSP

  B->>A: DELETE /api/upload/<id>
  A->>D: does any saved sheet link it?
  alt linked
    A-->>B: kept
  else not linked
    A->>D: delete row (RLS)
    A->>V: delete blob
  end
```

Files are deleted when they are removed in the Diseño step, when an edit that
dropped them is saved, when their sheet is deleted, and on **Limpiar**. In
each case the delete route keeps any file a saved sheet still links to.

**Abandoned uploads.** A draft that is never saved leaves its files behind.
Once a day per browser, `UploadSweep` calls `POST /api/upload/cleanup`, which
deletes (`src/lib/upload/cleanup.ts`):

- `diseno_files` rows older than 30 days that no saved sheet links to, except
  IDs from the signed-in user's drafts in this browser;
- blobs older than 24 hours that have no row (an upload that never finished).

Editors sweep their own files, admins everyone's. It runs with the user's
session, so RLS sets the scope.

## Security headers

`next.config.ts` sets a Content-Security-Policy, `X-Frame-Options: DENY`,
`Referrer-Policy` and `Permissions-Policy` on every page. File downloads get a
sandboxing CSP and `nosniff`, because an uploaded SVG could hold scripts.
`e2e/signed-out.spec.ts` and `e2e/files.spec.ts` check them.

## Environments

| Where | Database | Files | Used for |
| --- | --- | --- | --- |
| Production | Shared Supabase project | `rhino-origin-design` | Real work |
| Vercel previews | Shared Supabase project (real data) | `rhino-origin-design` | Reviewing pull requests |
| `npm run test:e2e` | Local Supabase in Docker | `rhino-origin-e2e` in CI; none locally unless its token is set (file tests skip) | Playwright tests |
| `npm run demo` | Local Supabase with demo data | none, or `rhino-origin-e2e` | Demos, screenshots |

Environment variables:

| Variable | Used for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase client (public by design; RLS protects the data) |
| `DESIGN_READ_WRITE_TOKEN` | The private Blob store. Without it, uploads answer "File storage is not configured" |
| `NPM_TOKEN` | Installing `@rhino-automotive-glass/auth-ui` from GitHub Packages |
| `E2E_BLOB_READ_WRITE_TOKEN` | Tests (CI secret) and the local demo: the throwaway `rhino-origin-e2e` store, never production files. `e2e/blob-store.ts` refuses any other store's token |

## Changing the database

Origin's migrations go to a project every Rhino app uses, so they follow
[supabase/migrations/README.md](../supabase/migrations/README.md): applied by
hand, checked against the production schema snapshot from
`rhino-product-code-description`, and covered by the e2e database
(`scripts/e2e-db.sh` loads the snapshot, then every migration it doesn't
contain yet).
