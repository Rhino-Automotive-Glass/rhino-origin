# Rhino Origin

*Sistema de Formatos de Origen*: where Rhino Automotive Glass records origin
sheets (*hojas de origen*), the manufacturing spec for each glass part.
Editors fill in a sheet through a nine-step form, QA verifies it, and everyone
with a role can read it.

Production: https://origin.app.rhinoautoglass.mx

![Sheet list](docs/images/sheet-list-editor.png)

## Documentation

| For | Read |
| --- | --- |
| People using the app | [User guide](docs/user-guide.md): roles, creating, verifying and editing sheets, design files, troubleshooting |
| Developers | [Architecture](docs/architecture.md): how the pieces fit, data model, permissions, the life of a design file, environments |
| Sign-in and security | [Authentication](docs/authentication.md): sign-in, proxy, roles, file ownership, sheet integrity rules |
| Database changes | [Migrations](supabase/migrations/README.md): applying changes to the Supabase project every Rhino app shares |
| Demos and videos | [Demo script](docs/demo-script.md): local demo data and a scene-by-scene walkthrough |
| AI coding agents | [`.claude/skills/rhino-origin/SKILL.md`](.claude/skills/rhino-origin/SKILL.md): rules and map of this repo |

## How it works, in short

- A sheet has a header (Rhino code, description, external key) and nine
  steps: Preparación, Diseño, Corte, Pulido, Barrenos, Marca, Serigrafía,
  Templado, Observaciones. It is stored as one row of `origin_sheets`, with
  the steps in a JSON column.
- Design files (images, PDF, TXT, DXF/DWG, up to 100 MB) go to a private Vercel
  Blob store and are opened only through the app, by their uploader or an
  admin.
- Roles come from Rhino Access. The database enforces them with row level
  security and triggers; the screen only hides what a role can't do.

| Role | Can |
| --- | --- |
| super_admin, admin | Everything, on every sheet |
| editor | Create sheets; edit and delete their own |
| quality_assurance | Verify and unverify any sheet |
| approver, viewer | Read sheets |
| no role | Nothing |

## Stack

- Next.js 16 (App Router), React 19, Tailwind CSS 4, TypeScript
- Supabase (Postgres, Auth, RLS), in the project shared by every Rhino app
- `@rhino-automotive-glass/auth-ui` for sign-in pages, the email-link
  callback and the session proxy
- Vercel Blob for design files (private store `rhino-origin-design`), Vercel
  for hosting

## Run it locally

### With demo data (no accounts needed)

Needs Docker, the Supabase CLI, `psql`, and a checkout of
[rhino-product-code-description](https://github.com/Rhino-Automotive-Glass/rhino-product-code-description)
at `../rhino-product-code-description` (or `E2E_BASELINE_DIR`), which holds
the production schema snapshot.

```bash
export NPM_TOKEN=$(gh auth token)   # auth-ui comes from GitHub Packages
npm install
npm run demo
```

Open http://localhost:3300 and sign in as `ana.garcia@demo.test` (editor),
`carmen.qa@demo.test` (QA), `admin@demo.test` or `consulta@demo.test`
(viewer), password `demo-local-password`. Everything runs against a local
database with made-up sheets; see the [demo script](docs/demo-script.md).

### Against the shared project

1. `npm install` as above (`gh auth refresh -s read:packages` if npm answers
   401).
2. Create `.env.local`:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
   DESIGN_READ_WRITE_TOKEN=<token of the private rhino-origin-design Blob store>
   ```

   `vercel env pull .env.local` fetches them if the project is linked. This
   is real data: what you save locally is saved in production.

3. `npm run dev` and open http://localhost:3000. You need an account with a
   role, given in Rhino Access; self-signup is closed.

## Scripts

| Script | Does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run e2e:db` | Local Supabase for the end-to-end tests |
| `npm run test:e2e` | Playwright tests (after `e2e:db`) |
| `npm run demo:db` | Local Supabase with demo data |
| `npm run demo` | `demo:db`, then the app at http://localhost:3300 |
| `npm run docs:screenshots` | Retakes `docs/images/` from the demo data |

## Abandoned uploads

A file uploaded in a draft that is never saved stays in the Blob store and in
`diseno_files`. Once a day per browser, the app (`UploadSweep`) asks
`POST /api/upload/cleanup` to delete files older than 30 days that no saved
sheet links to, and blobs whose upload never got a row (after 24 hours).
Editors sweep their own files and admins everyone's; the request runs with the
user's session, so RLS sets the scope and no service key is needed. Each
browser sends the current user's draft file IDs to keep. A draft in another
browser untouched for 30 days loses its files. See `src/lib/upload/cleanup.ts`.

## End-to-end tests

Playwright tests in `e2e/` sign in as each role and use the app the way people
do: create, edit and delete sheets, verify them as QA, read-only access, file
cleanup when sheets are deleted or edited, the abandoned-upload sweep, the
login page and the security headers, and who may open a design file.

They run against a throwaway **local** Supabase in Docker, never the shared
project:

1. `npm run e2e:db` starts it (ports 255xx) and loads the production snapshot
   from rhino-product-code-description (`supabase/e2e/schema.sql`), then
   every Origin migration the snapshot does not contain yet
   (`supabase/e2e/migrations-in-baseline.txt`), then the test users
   (`supabase/e2e/seed.sql`, one per role, password `e2e-local-password`), and
   checks the security invariants.
2. `npm run test:e2e` builds the app against it and runs the tests on port 3200.

Needs Docker, the Supabase CLI and `psql`. Stop the stack with `supabase stop`.
`npm run demo:db` loads the same database plus `supabase/demo/seed.sql`.

**Design files.** In CI the app stores files in `rhino-origin-e2e`, a private
Blob store used only by these tests, whose read-write token is the
`E2E_BLOB_READ_WRITE_TOKEN` secret (Actions and Dependabot). There the tests
also upload a file through the wizard, open it through the app and check its
blob goes with the sheet, and the sweep removes blobs. Without the token, as
on a laptop or in a pull request from a fork, the app has no store: file reads
stop at 503 and the store-backed tests are skipped. To run them locally, set
`E2E_BLOB_READ_WRITE_TOKEN` (Vercel: project env, Development). The tests
refuse any other store's token, and never pass `DESIGN_READ_WRITE_TOKEN` to
the app under test.

## CI and dependencies

CI (`.github/workflows/ci.yml`) runs `npm audit` (fails on high and critical),
lint (no warnings allowed), typecheck and build on every pull request (job
`check`), and the end-to-end tests (job `e2e`); `main` only accepts changes
whose required jobs passed. Vercel builds a preview for each pull request and
deploys `main` to production. GitHub secret scanning, push protection and
CodeQL are on.

Dependabot (`.github/dependabot.yml`) opens update pull requests every Monday:
one grouped pull request for minor and patch updates, one per major update.
`@supabase/ssr` is left out: raise it together with `auth-ui`.

`overrides` in `package.json` raises `zod` under `@vercel/cli-config` (pulled in
by `@vercel/blob` through `@vercel/oidc` 3.x, which pins `zod` 4.1.11) past
GHSA-mrhx-c7xc-m3w5. Remove it once `@vercel/blob` depends on `@vercel/oidc` 6
or later (`npm ls zod`).
