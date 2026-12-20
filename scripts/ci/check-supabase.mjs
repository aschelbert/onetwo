#!/usr/bin/env node
// Checks that a Supabase project has what the code in this checkout needs:
// every migration file applied, and every edge function deployed.
//
//   node scripts/ci/check-supabase.mjs --project <ref> --label staging [--base <git ref>] [--strict]
//
// --base    list the migrations and functions changed since that ref in the summary
// --strict  a missing SUPABASE_ACCESS_TOKEN fails the check when supabase/ changed
//           since --base (without --strict a missing token only skips the check)
//
// Migrations are matched by name, not version: they are applied through the
// Supabase tools, which stamp their own version, so `20261219120000_disputes.sql`
// shows up remotely as `20261219234348 disputes`.

import { execFileSync } from 'node:child_process';
import { appendFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Migrations older than this were applied before names were kept in step with
// the files (staging was built from one combined baseline), so they are not checked.
export const FIRST_CHECKED_VERSION = '20261113000000';

/** `20261219120000_disputes.sql` and `033_pending_checkouts` both lose their numeric prefixes. */
export function migrationName(fileOrName) {
  return fileOrName.replace(/\.sql$/, '').replace(/^(\d+_)+/, '');
}

function isChecked(version) {
  return /^\d{14}$/.test(version) && version >= FIRST_CHECKED_VERSION;
}

/**
 * @param {string[]} files file names in supabase/migrations
 * @param {{version: string, name: string}[]} applied rows from the project's migration history
 */
export function compareMigrations(files, applied) {
  const appliedNames = new Set(applied.map(m => migrationName(m.name ?? '')));
  const fileNames = new Set(files.map(migrationName));
  const missing = files
    .filter(f => f.endsWith('.sql') && isChecked(f.split('_')[0]))
    .filter(f => !appliedNames.has(migrationName(f)));
  const unfiled = applied
    .filter(m => isChecked(m.version) && !fileNames.has(migrationName(m.name ?? '')))
    .map(m => `${m.version} ${m.name}`);
  return { missing, unfiled };
}

/**
 * @param {string[]} dirs directory names in supabase/functions
 * @param {{slug: string}[]} deployed
 */
export function compareFunctions(dirs, deployed) {
  const slugs = new Set(deployed.map(f => f.slug));
  return dirs.filter(d => !d.startsWith('_') && !slugs.has(d));
}

/** Paths changed under supabase/ → the migration files and function names they touch. */
export function changedSince(paths, allFunctions) {
  const migrations = [];
  const functions = new Set();
  for (const p of paths) {
    const m = p.match(/^supabase\/migrations\/(.+\.sql)$/);
    if (m) migrations.push(m[1]);
    const f = p.match(/^supabase\/functions\/([^/]+)\//);
    if (!f) continue;
    if (f[1].startsWith('_')) allFunctions.forEach(name => functions.add(name));
    else functions.add(f[1]);
  }
  return { migrations, functions: [...functions].sort() };
}

function args(argv) {
  const out = { strict: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--strict') out.strict = true;
    else if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[++i];
  }
  return out;
}

async function api(path, token) {
  const base = process.env.SUPABASE_API_URL ?? 'https://api.supabase.com';
  const res = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Supabase API ${path} answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

function summary(lines) {
  const text = lines.join('\n') + '\n';
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  console.log(text);
}

async function main() {
  const { project, label = project, base, strict } = args(process.argv.slice(2));
  if (!project) throw new Error('--project <ref> is required');

  const files = readdirSync('supabase/migrations').sort();
  const dirs = readdirSync('supabase/functions', { withFileTypes: true })
    .filter(d => d.isDirectory()).map(d => d.name).sort();
  const localFunctions = dirs.filter(d => !d.startsWith('_'));

  let changed = { migrations: [], functions: [] };
  if (base) {
    const diff = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`, '--', 'supabase/'], { encoding: 'utf8' });
    changed = changedSince(diff.split('\n').filter(Boolean), localFunctions);
  }

  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) {
    const touched = changed.migrations.length + changed.functions.length > 0;
    if (strict && touched) {
      console.error(`::error::This change touches supabase/ and the SUPABASE_ACCESS_TOKEN secret is not set, so the ${label} database cannot be checked. Add the secret (see docs/releasing.md).`);
      process.exit(1);
    }
    console.log(`::notice::SUPABASE_ACCESS_TOKEN is not set; skipped the ${label} database check.`);
    return;
  }

  const [applied, deployed] = await Promise.all([
    api(`/v1/projects/${project}/database/migrations`, token),
    api(`/v1/projects/${project}/functions`, token),
  ]);
  const { missing, unfiled } = compareMigrations(files, applied);
  const absent = compareFunctions(dirs, deployed);

  const lines = [`## ${label} database`, ''];
  if (missing.length) {
    lines.push(`**Not applied on ${label}:**`, ...missing.map(f => `- \`supabase/migrations/${f}\``), '');
  }
  if (absent.length) {
    lines.push(`**Edge functions not deployed on ${label}:**`, ...absent.map(f => `- \`${f}\``), '');
  }
  if (!missing.length && !absent.length) {
    lines.push(`Every migration is applied and every edge function exists on ${label}.`, '');
  }
  if (changed.functions.length) {
    const byslug = new Map(deployed.map(f => [f.slug, f]));
    lines.push(
      `**Edge functions changed since \`${base}\`.** Confirm each was redeployed to ${label}:`,
      ...changed.functions.map(name => {
        const at = byslug.get(name)?.updated_at;
        return `- \`${name}\` (last deployed ${at ? new Date(at).toISOString() : 'never'})`;
      }),
      '',
    );
  }
  if (unfiled.length) {
    lines.push(
      `Applied on ${label} with no file in the repo (not blocking):`,
      ...unfiled.map(m => `- ${m}`),
      '',
    );
  }
  summary(lines);

  for (const f of missing) console.error(`::error file=supabase/migrations/${f}::Not applied on ${label}. Apply it there, under the same name, then re-run this check.`);
  for (const f of absent) console.error(`::error::Edge function ${f} is not deployed on ${label}.`);
  if (missing.length || absent.length) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    console.error(`::error::${err.message}`);
    process.exit(1);
  });
}
