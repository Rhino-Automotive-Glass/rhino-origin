# Rhino Origin

Sistema de Formatos de Origen: the app where Rhino Automotive Glass records
origin sheets (hojas de origen), the manufacturing spec for each glass part.
A sheet is filled in through a step-by-step form (preparación, diseño, corte,
barrenos, templado, pulido, serigrafía, marca, observaciones), saved, then
verified by QA.

Production: https://origin.app.rhinoautoglass.mx

## Stack

- Next.js 16 (App Router), React 19, Tailwind CSS 4, TypeScript
- Supabase (Postgres, Auth, RLS), in the project shared by every Rhino app
- `@rhino-automotive-glass/auth-ui` for sign-in pages, the email-link
  callback and the session proxy
- Vercel Blob for design files (private store `rhino-origin-design`; files open
  only through `GET /api/upload/<id>`, for the uploader or an admin), Vercel for
  hosting (Node 24)

### Abandoned uploads

A file uploaded in a draft that is never saved stays in the Blob store and in
`diseno_files`. Once a day per browser, the app (`UploadSweep`) asks
`POST /api/upload/cleanup` to delete files older than 30 days that no saved
sheet links to, and blobs whose upload never got a row (after 24 hours).
Editors sweep their own files and admins everyone's; the request runs with the
user's session, so RLS sets the scope and no service key is needed. Each
browser sends its own draft's file ids, which are kept; a draft in another
browser untouched for 30 days loses its files. See `src/lib/upload/cleanup.ts`.

## Local development

1. Install dependencies. `@rhino-automotive-glass/auth-ui` comes from GitHub
   Packages (see `.npmrc`), so npm needs a token with `read:packages`:

   ```bash
   export NPM_TOKEN=$(gh auth token)   # gh auth refresh -s read:packages if needed
   npm install
   ```

2. Create `.env.local`:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
   DESIGN_READ_WRITE_TOKEN=<token of the private rhino-origin-design Blob store>
   ```

   `vercel env pull .env.local` fetches them if the project is linked.

3. `npm run dev` and open http://localhost:3000. You need an account with a
   role, given in Rhino Access; self-signup is closed.

## Scripts

| Script | Does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |

CI (`.github/workflows/ci.yml`) runs `npm audit` (fails on high and critical),
lint (no warnings allowed), typecheck and build on every pull request (job
`check`), and the end-to-end tests (job `e2e`, below); `main` only accepts
changes whose required jobs passed. Vercel builds a preview for each
pull request and deploys `main` to production.

Dependabot (`.github/dependabot.yml`) opens update pull requests every Monday:
one grouped pull request for minor and patch updates, one per major update.
`@supabase/ssr` is left out: raise it together with `auth-ui`.

`overrides` in `package.json` raises `zod` under `@vercel/cli-config` (pulled in
by `@vercel/blob` through `@vercel/oidc` 3.x, which pins `zod` 4.1.11) past
GHSA-mrhx-c7xc-m3w5. Remove it once `@vercel/blob` depends on `@vercel/oidc` 6
or later (`npm ls zod`).

## End-to-end tests

Playwright tests in `e2e/` sign in as each role and use the app the way people
do: create, edit and delete sheets, verify them as QA, read-only access, file
cleanup when sheets are deleted or edited, the abandoned-upload sweep, the
login page and the security headers, and who may open a design file. Uploads to Vercel Blob are not
covered (they need the real store).

They run against a throwaway **local** Supabase in Docker, never the shared
project:

1. `npm run e2e:db` starts it (ports 255xx) and loads the production snapshot
   from [rhino-product-code-description](https://github.com/Rhino-Automotive-Glass/rhino-product-code-description)
   (`supabase/e2e/schema.sql`), then every Origin migration the snapshot does not
   contain yet (`supabase/e2e/migrations-in-baseline.txt`), then the test users
   (`supabase/e2e/seed.sql`, one per role, password `e2e-local-password`), and
   checks the security invariants. It expects a checkout of that repository at
   `../rhino-product-code-description`, or `E2E_BASELINE_DIR`.
2. `npm run test:e2e` builds the app against it and runs the tests on port 3200.

Needs Docker, the Supabase CLI and `psql`. Stop the stack with `supabase stop`.

## Roles

Roles come from Rhino Access and are enforced by RLS; the UI only hides what a
role cannot do.

| Role | Can |
| --- | --- |
| super_admin, admin | Everything, on every sheet |
| editor | Create sheets; edit and delete their own |
| quality_assurance | Verify and unverify any sheet |
| approver, viewer | Read sheets |
| no role | Nothing |

## Docs

- [`docs/authentication.md`](docs/authentication.md): sign-in, proxy, roles,
  design file ownership, sheet integrity rules
- [`supabase/migrations/README.md`](supabase/migrations/README.md): how this
  app's database changes are applied to the shared project
