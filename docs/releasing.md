# Releasing

Work reaches production in two steps, and the second one is deliberate.

| | Staging | Production |
|---|---|---|
| Git branch | `main` | `production` |
| Site | staging.getonetwo.com | app.getonetwo.com, getonetwo.com |
| Supabase project | `onetwo-staging` (`eoruhcvukthgmjljmrfz`) | `HOA` (`eaalfhrrytnmtzqjruxg`) |
| Gets code when | a pull request merges into `main` | a release pull request merges into `production` |

## Day to day

1. Branch from `main`, open a pull request into `main`.
2. If the change has a migration, add the file under `supabase/migrations/`.
   CI (`staging-database`) checks the file and shows what the merge will apply
   and deploy on staging.
3. Merge. Vercel deploys `main` to staging.getonetwo.com, and the
   **Deploy Supabase** workflow applies new migrations and deploys changed edge
   functions to the staging project.
4. Try it on staging.

Nothing in these steps touches production.

## Releasing to production

1. Open the release pull request, `main` into `production`:
   https://github.com/aschelbert/onetwo/compare/production...main?expand=1&template=release.md&title=Release
2. The **release gate** runs on it and blocks the merge unless:
   - the pull request comes from `main` (no feature branch goes straight to production);
   - CI passed on the commit;
   - that exact commit is deployed and live on staging;
   - staging has every migration and edge function in the repo, so what is
     being released is what was tested.

   It also lists the migrations and edge functions the merge will send to production.
3. Merge with **Create a merge commit**. Vercel deploys `production`, and
   **Deploy Supabase** applies the migrations and deploys the functions to the
   production project.

If `main` moves while the release is open, the pull request picks up the new
commits and the gate runs again on them.

The database change and the new code go out at the same moment, not one after
the other. So a migration has to work with the code production is running
before the release, and the new code has to tolerate the migration landing a
minute late: add first, remove in a later release.

## When Deploy Supabase fails

The run's summary says which migration failed and which were not attempted. A
failed migration is rolled back; nothing after it is tried.

- Fix it with a new pull request into `main` (correct the file, or add a new
  migration), then release again.
- To retry without a code change, run **Deploy Supabase** by hand (Actions →
  Deploy Supabase → Run workflow) on `main` for staging or on `production` for
  production. It applies whatever is pending and deploys every edge function
  that changed since the last run that fully succeeded there, so a failed run
  is caught up by the next one. Name functions, or say `all`, to deploy others.
- The release gate will not pass while edge functions on `main` are newer than
  the last successful Deploy Supabase run on staging.

## Something is wrong in production

- **Roll back first.** In Vercel, open the previous production deployment and
  choose Instant Rollback. That takes seconds and needs no code change.
- **Then fix forward** through the normal path: pull request into `main`,
  check on staging, release. There is no shortcut branch into `production`.

## Migrations

- One file per migration in `supabase/migrations/`, named
  `<14-digit timestamp>_<name>.sql`, with a name no other migration uses.
- Files are matched to applied migrations by `<name>`, and applied in file
  order. A migration already on a project under that name is skipped, so one
  you applied to staging by hand while building a change is not run twice.
- Migrations before 2026-11-13 are left alone; their history differs between
  the two projects.
- Never apply a migration to production by hand. The release does it.

## Edge functions

- A function is deployed when a file in its folder changes, or a file under
  `_shared/` that it imports.
- Every function needs a `[functions.<name>]` entry with `verify_jwt` in
  `supabase/config.toml`. CI fails without one, because a function with no
  entry would be deployed with JWT verification on. Changing the value takes
  effect the next time that function is deployed.
- Function secrets (API keys and the like) are not deployed. Set them in each
  Supabase project.

## One-time setup

These live outside the repo. The checks above depend on them.

1. **`production` branch**: created from the commit that is live today.
2. **Vercel, projects `onetwo` and `onetwo-admin`**: Settings → Environments →
   Production → Branch Tracking set to `production`.
3. **Vercel, project `onetwo`**: Settings → Domains → `staging.getonetwo.com`
   assigned to the `main` branch. The Preview environment variables must point
   at the staging Supabase project for every preview branch, not only a branch
   called `staging`.
4. **GitHub secrets**, under Settings → Secrets and variables → Actions. Both
   are Supabase access tokens (supabase.com → Account → Access Tokens) for both
   projects.
   - `SUPABASE_ACCESS_TOKEN`: used by the checks (`staging-database`, the
     release gate) to read which migrations and edge functions each project has.
   - `SUPABASE_W_TOKEN`: used by **Deploy Supabase** to apply migrations and
     deploy edge functions, so it must be allowed to write both (including the
     `edge_functions_write` permission). If it is missing, Deploy Supabase
     falls back to `SUPABASE_ACCESS_TOKEN`.

   Without a token that can write, nothing is deployed and releases are refused.
5. **GitHub rulesets** (Settings → Rules → Rulesets):
   - `main`: require a pull request; require status checks `build` and
     `staging-database`; block force pushes and deletion.
   - `production`: require a pull request; allowed merge method: merge only;
     require status checks `build` and `release-gate`; block force pushes and
     deletion.
6. The old `staging` and `saging` branches can be deleted once the above is in
   place. `main` already contains everything on them.
