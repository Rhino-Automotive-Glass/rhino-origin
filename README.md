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
- Vercel Blob for design files, Vercel for hosting (Node 24)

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
   BLOB_READ_WRITE_TOKEN=<Vercel Blob token>   # design file uploads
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
lint (no warnings allowed), typecheck and build on every pull request; `main`
only accepts changes whose `check` job passed. Vercel builds a preview for each
pull request and deploys `main` to production.

Dependabot (`.github/dependabot.yml`) opens update pull requests every Monday:
one grouped pull request for minor and patch updates, one per major update.
`@supabase/ssr` is left out: raise it together with `auth-ui`.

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
