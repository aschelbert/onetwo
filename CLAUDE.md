# ONE two

Vite + React app (`src/`), Supabase backend (`supabase/`), deployed on Vercel.
`onetwo-govops/` is the separate admin console (Next.js) with its own CLAUDE.md.

## Checks

```bash
npx tsc --noEmit
npm run build
npm test
```

## Staging first, always

`main` is staging. `production` is production. The full process is in
[docs/releasing.md](docs/releasing.md); these rules are not optional:

- Pull requests go into `main`. Never push to `production`, and never open a
  pull request into it from anything but `main`.
- Merging into `main` deploys to staging.getonetwo.com, not to customers.
  Do not describe merged work as live or released.
- Merging into `main` also applies new migrations and deploys changed edge
  functions to the **staging** Supabase project (`onetwo-staging`,
  `eoruhcvukthgmjljmrfz`). You may apply a migration or deploy a function to
  staging by hand while building a change; apply a migration under its file's
  name (`20261219120000_disputes.sql` is applied as `disputes`) so the merge
  skips it instead of running it twice.
- Never apply a migration or deploy a function to the production project
  (`HOA`, `eaalfhrrytnmtzqjruxg`) by hand. The release does it. The exception
  is the user asking for that specific production change.
- Give each migration file a 14-digit timestamp and a name no other migration
  uses. A new edge function needs a `[functions.<name>]` entry with
  `verify_jwt` in `supabase/config.toml`. CI fails otherwise.
- A migration is applied to production at the same moment the new code
  deploys, so it must work with the code already running there.
- Releasing is its own request: open the release pull request (`main` into
  `production`), let the release gate pass, merge with a merge commit.
