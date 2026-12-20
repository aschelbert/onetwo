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
- Migrations and edge functions go to the **staging** Supabase project
  (`onetwo-staging`, `eoruhcvukthgmjljmrfz`) while you work on a change. Do not
  apply or deploy anything to the production project (`HOA`,
  `eaalfhrrytnmtzqjruxg`) unless the user asks for a release or for that
  specific production change.
- Name an applied migration exactly as its file is named after the timestamp
  (`20261219120000_disputes.sql` is applied as `disputes`). CI matches on it.
- A migration must work with the code already running in production, because
  it is applied there before the release merges.
- Releasing is its own request: open the release pull request (`main` into
  `production`), let the release gate pass, merge with a merge commit.
