# FrankiFlow Mail

Internal webmail for FrankiFlow team and shared mailboxes.

## Where things are
- `src/` Next.js app (static export: no server code, API routes or middleware).
- `netlify/functions/` server side. `neon/` database rules and setup notes (`neon/README.md`).
- `supabase/` production backend until production moves to Neon. `legacy/` the old static app.
- `DESIGN.md` is the source of truth for the look; use the tokens in `src/styles/tokens.css`.
- `docs/v2/SPEC.md` is the original v2 contract. It predates the Neon move; where they differ, the code and `neon/README.md` win. `README.md` still describes the old app.

## Backend
`develop` runs on Neon (database branch `develop`). Production still uses Supabase. Do not change production data, secrets or webhooks without the owner's approval.

## Checks
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run e2e` for UI changes (needs a build first)

## Rules
- Work on `develop`. `main` is production: no pushes, and pull requests to it need the owner's `production-approved` label.
- Never send real email in a test.
- Make the smallest complete change; do not add dependencies without a reason.
- Never write secrets into files.
- Netlify fails the build if the value of a secret variable appears in the repository.
