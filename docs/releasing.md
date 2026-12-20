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
2. If the change has a migration or touches an edge function, apply it to
   **staging only**. CI (`staging-database`) fails the pull request until
   staging has every migration and function the code needs.
3. Merge. Vercel deploys `main` to staging.getonetwo.com.
4. Try it on staging.

Nothing in these steps touches production.

## Releasing to production

1. Open the release pull request, `main` into `production`:
   https://github.com/aschelbert/onetwo/compare/production...main?expand=1&template=release.md&title=Release
2. The **release gate** runs on it and blocks the merge unless:
   - the pull request comes from `main` (no feature branch goes straight to production);
   - CI passed on the commit;
   - that exact commit is deployed and live on staging;
   - production's database has every migration in the repo, and every edge function exists there.
3. If the gate reports missing migrations or lists changed edge functions,
   apply them to production now, then re-run the gate. Database changes land
   before the code that uses them, so a migration has to work with the code
   production is running today: add first, remove in a later release.
4. Merge with **Create a merge commit**. Vercel deploys `production`.

If `main` moves while the release is open, the pull request picks up the new
commits and the gate runs again on them.

## Something is wrong in production

- **Roll back first.** In Vercel, open the previous production deployment and
  choose Instant Rollback. That takes seconds and needs no code change.
- **Then fix forward** through the normal path: pull request into `main`,
  check on staging, release. There is no shortcut branch into `production`.

## Migrations

- One file per migration in `supabase/migrations/`, named
  `<14-digit timestamp>_<name>.sql`.
- Apply it under the same `<name>`. The checks match files to applied
  migrations by name, because the Supabase tools stamp their own version.
- Applied to staging during the pull request; applied to production during
  the release. Never production first.

## One-time setup

These live outside the repo. The checks above depend on them.

1. **`production` branch**: created from the commit that is live today.
2. **Vercel, projects `onetwo` and `onetwo-admin`**: Settings → Environments →
   Production → Branch Tracking set to `production`.
3. **Vercel, project `onetwo`**: Settings → Domains → `staging.getonetwo.com`
   assigned to the `main` branch. The Preview environment variables must point
   at the staging Supabase project for every preview branch, not only a branch
   called `staging`.
4. **GitHub secret `SUPABASE_ACCESS_TOKEN`**: Settings → Secrets and variables →
   Actions. A Supabase access token (supabase.com → Account → Access Tokens)
   that can read both projects. Without it the staging check is skipped, and a
   release that touches `supabase/` is refused.
5. **GitHub rulesets** (Settings → Rules → Rulesets):
   - `main`: require a pull request; require status checks `build` and
     `staging-database`; block force pushes and deletion.
   - `production`: require a pull request; allowed merge method: merge only;
     require status checks `build` and `release-gate`; block force pushes and
     deletion.
6. The old `staging` and `saging` branches can be deleted once the above is in
   place. `main` already contains everything on them.
