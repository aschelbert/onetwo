#!/usr/bin/env node
// Keeps a Supabase project in step with supabase/ in this checkout.
//
//   node scripts/ci/supabase-sync.mjs <mode> --project <ref> --label staging [--base <git ref>]
//
//   check  fail unless every migration is applied and every edge function exists
//   plan   report what `apply` would do; fails only on a problem in the files
//   apply  apply the pending migrations, in file order, and print the edge
//          functions to deploy (as `functions=` in $GITHUB_OUTPUT)
//
// --base       edge functions changed since this ref are the ones to deploy
// --functions  `changed` (default), `all`, or a space-separated list of names
//
// Migrations are matched by name, not version: a migration applied through the
// Supabase tools is stamped with the time it was applied, so
// `20261219120000_disputes.sql` shows up remotely as `20261219234348 disputes`.

import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Migrations older than this were applied before names were kept in step with
// the files (staging was built from one combined baseline), so they are left alone.
export const FIRST_MANAGED_VERSION = '20261113000000';

/** `20261219120000_disputes.sql` and `033_pending_checkouts` both lose their numeric prefixes. */
export function migrationName(fileOrName) {
  return fileOrName.replace(/\.sql$/, '').replace(/^(\d+_)+/, '');
}

function isManaged(version) {
  return /^\d{14}$/.test(version) && version >= FIRST_MANAGED_VERSION;
}

/**
 * @param {string[]} files file names in supabase/migrations
 * @param {{version: string, name: string}[]} applied rows from the project's migration history
 * @returns missing: managed files not applied, in the order to apply them;
 *          unfiled: applied migrations with no file
 */
export function compareMigrations(files, applied) {
  const appliedNames = new Set(applied.map(m => migrationName(m.name ?? '')));
  const fileNames = new Set(files.map(migrationName));
  const missing = files
    .filter(f => f.endsWith('.sql') && isManaged(f.split('_')[0]))
    .filter(f => !appliedNames.has(migrationName(f)))
    .sort();
  const unfiled = applied
    .filter(m => isManaged(m.version) && !fileNames.has(migrationName(m.name ?? '')))
    .map(m => `${m.version} ${m.name}`);
  return { missing, unfiled };
}

/** Problems in the files themselves, whatever the database holds. */
export function lint(files, functionDirs, configToml) {
  const problems = [];
  const seen = new Map();
  for (const f of files.filter(f => f.endsWith('.sql'))) {
    const version = f.split('_')[0];
    if (!/^\d{14}$/.test(version)) {
      // The numbered files (001_ to 070_) predate timestamps; nothing new should look like them.
      if (!/^\d{3}$/.test(version)) problems.push(`supabase/migrations/${f}: name it <14-digit timestamp>_<name>.sql`);
      continue;
    }
    if (!isManaged(version)) continue;
    const name = migrationName(f);
    if (!/^[a-z0-9_]+$/.test(name)) problems.push(`supabase/migrations/${f}: use only lowercase letters, digits and underscores after the timestamp`);
    // Matching is by name, so a second file with the same name would never be applied.
    if (seen.has(name)) problems.push(`supabase/migrations/${f}: same name as ${seen.get(name)}; give it its own name`);
    seen.set(name, f);
  }
  // A function with no entry would be deployed with JWT verification on by
  // default, which silently locks out webhooks and signed-out callers.
  for (const dir of functionDirs.filter(d => !d.startsWith('_'))) {
    if (verifyJwt(configToml, dir) === undefined) {
      problems.push(`supabase/config.toml: add [functions.${dir}] with verify_jwt = true or false`);
    }
  }
  return problems;
}

/** The verify_jwt setting for a function in config.toml, or undefined when it has none. */
export function verifyJwt(configToml, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const section = configToml.match(new RegExp(`^\\[functions\\.${escaped}\\]\\s*\\n((?:(?!\\[).*\\n?)*)`, 'm'));
  const value = section?.[1].match(/^\s*verify_jwt\s*=\s*(true|false)\s*$/m);
  return value ? value[1] === 'true' : undefined;
}

/**
 * Edge functions touched by a set of changed paths. A change under _shared
 * reaches every function that imports that file, directly or through another
 * shared file.
 * @param {string[]} paths changed paths
 * @param {Record<string, string[]>} imports function name → the _shared files it imports
 * @param {Record<string, string[]>} sharedImports _shared file → the _shared files it imports
 */
export function changedFunctions(paths, imports, sharedImports = {}) {
  const functions = new Set();
  const shared = new Set();
  for (const p of paths) {
    const m = p.match(/^supabase\/functions\/([^/]+)\/(.+)$/);
    if (!m) continue;
    if (m[1].startsWith('_')) shared.add(m[2]);
    else if (m[1] in imports) functions.add(m[1]);
  }
  for (let grew = true; grew; ) {
    grew = false;
    for (const [file, uses] of Object.entries(sharedImports)) {
      if (!shared.has(file) && uses.some(u => shared.has(u))) {
        shared.add(file);
        grew = true;
      }
    }
  }
  for (const [name, uses] of Object.entries(imports)) {
    if (uses.some(u => shared.has(u))) functions.add(name);
  }
  return [...functions].sort();
}

/** Relative imports in one source file that start with `prefix`, with the prefix removed. */
function importsInFile(path, prefix) {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...readFileSync(path, 'utf8').matchAll(new RegExp(`['"]${escaped}([^'"]+)['"]`, 'g'))].map(m => m[1]);
}

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? sourceFiles(`${dir}/${e.name}`) : /\.(ts|tsx|js|mjs)$/.test(e.name) ? [`${dir}/${e.name}`] : [],
  );
}

function parseArgs(argv) {
  const out = { mode: argv[0], functions: 'changed' };
  for (let i = 1; i < argv.length; i++) {
    if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[++i] ?? '';
  }
  return out;
}

async function api(path, token, body) {
  const base = process.env.SUPABASE_API_URL ?? 'https://api.supabase.com';
  const res = await fetch(`${base}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`Supabase API ${path} answered ${res.status}: ${text.slice(0, 400)}`);
    err.status = res.status;
    throw err;
  }
  return text ? JSON.parse(text) : null;
}

/** Runs one migration and records it under its file's name. Rolled back as a whole if it fails. */
async function applyMigration(project, token, file, takenVersions) {
  const name = migrationName(file);
  const query = readFileSync(`supabase/migrations/${file}`, 'utf8');
  try {
    await api(`/v1/projects/${project}/database/migrations`, token, { name, query });
    return;
  } catch (err) {
    // Not every account can use the migrations endpoint. Fall through to
    // running the SQL and recording it ourselves; anything else is a real failure.
    if (err.status !== 403 && err.status !== 404) throw err;
  }
  let version = file.split('_')[0];
  if (takenVersions.has(version)) version = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  while (takenVersions.has(version)) version = String(BigInt(version) + 1n);
  takenVersions.add(version);
  let tag = '$m$';
  while (query.includes(tag)) tag = `$m${Math.random().toString(36).slice(2, 8)}$`;
  await api(`/v1/projects/${project}/database/query`, token, {
    query: `begin;\n${query}\n;insert into supabase_migrations.schema_migrations (version, name, statements) values ('${version}', '${name}', array[${tag}${query}${tag}]);\ncommit;`,
  });
}

function emit(lines) {
  const text = lines.join('\n') + '\n';
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  console.log(text);
}

async function main() {
  const { mode, project, label = project, base, functions: wanted } = parseArgs(process.argv.slice(2));
  if (!['check', 'plan', 'apply'].includes(mode)) throw new Error('mode must be check, plan or apply');
  if (!project) throw new Error('--project <ref> is required');

  const files = readdirSync('supabase/migrations').sort();
  const dirs = readdirSync('supabase/functions', { withFileTypes: true })
    .filter(d => d.isDirectory()).map(d => d.name).sort();
  const local = dirs.filter(d => !d.startsWith('_'));

  const problems = lint(files, dirs, readFileSync('supabase/config.toml', 'utf8'));
  for (const p of problems) console.error(`::error::${p}`);
  if (problems.length) process.exit(1);

  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) {
    if (mode !== 'plan') throw new Error(`SUPABASE_ACCESS_TOKEN is not set, so ${label} cannot be reached. See docs/releasing.md.`);
    // Pull requests from forks get no secrets; the files were still checked above.
    console.log(`::notice::SUPABASE_ACCESS_TOKEN is not set; skipped comparing against ${label}.`);
    return;
  }

  const [applied, deployed] = await Promise.all([
    api(`/v1/projects/${project}/database/migrations`, token),
    api(`/v1/projects/${project}/functions`, token),
  ]);
  const { missing, unfiled } = compareMigrations(files, applied);
  const slugs = new Set(deployed.map(f => f.slug));
  const absent = local.filter(d => !slugs.has(d));

  let changed = [];
  if (wanted === 'all') changed = local;
  else if (wanted !== 'changed') {
    changed = wanted.split(/[\s,]+/).filter(Boolean);
    const unknown = changed.filter(n => !local.includes(n));
    if (unknown.length) throw new Error(`No such edge function in supabase/functions: ${unknown.join(', ')}`);
  } else if (base && !/^0+$/.test(base)) {
    const sharedDir = 'supabase/functions/_shared';
    const sharedFiles = existsSync(sharedDir) ? sourceFiles(sharedDir).map(p => p.slice(sharedDir.length + 1)) : [];
    const diff = execFileSync('git', ['diff', '--name-only', base, 'HEAD', '--', 'supabase/functions/'], { encoding: 'utf8' });
    changed = changedFunctions(
      diff.split('\n').filter(Boolean),
      Object.fromEntries(local.map(n => [n, sourceFiles(`supabase/functions/${n}`).flatMap(p => importsInFile(p, '../_shared/'))])),
      Object.fromEntries(sharedFiles.map(f => [f, importsInFile(`${sharedDir}/${f}`, './')])),
    );
  }
  const toDeploy = [...new Set([...changed, ...absent])].sort();

  const lines = [`## ${label}`, ''];
  const list = (title, items) => items.length && lines.push(title, ...items.map(i => `- \`${i}\``), '');

  if (mode === 'check') {
    list(`**Not applied on ${label}:**`, missing.map(f => `supabase/migrations/${f}`));
    list(`**Edge functions not deployed on ${label}:**`, absent);
    if (!missing.length && !absent.length) lines.push(`Every migration is applied and every edge function exists on ${label}.`, '');
  } else if (mode === 'plan') {
    list(`**Migrations that will be applied to ${label}:**`, missing.map(f => `supabase/migrations/${f}`));
    list(`**Edge functions that will be deployed to ${label}:**`, toDeploy);
    if (!missing.length && !toDeploy.length) lines.push(`Nothing to apply or deploy on ${label}.`, '');
  } else {
    const taken = new Set(applied.map(m => m.version));
    const done = [];
    try {
      for (const file of missing) {
        console.log(`Applying ${file} to ${label}`);
        await applyMigration(project, token, file, taken);
        done.push(file);
      }
    } finally {
      list(`**Applied to ${label}:**`, done.map(f => `supabase/migrations/${f}`));
      const left = missing.slice(done.length);
      if (left.length) {
        list(`**Failed, and rolled back:**`, left.slice(0, 1).map(f => `supabase/migrations/${f}`));
        list(`**Not attempted:**`, left.slice(1).map(f => `supabase/migrations/${f}`));
        emit(lines);
      }
    }
    if (!missing.length) lines.push(`No migrations to apply on ${label}.`, '');
    list(`**Edge functions to deploy to ${label}:**`, toDeploy);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `functions=${toDeploy.join(' ')}\n`);
  }
  list(`Applied on ${label} with no file in the repo (left alone):`, unfiled);
  emit(lines);

  if (mode === 'check') {
    for (const f of missing) console.error(`::error file=supabase/migrations/${f}::Not applied on ${label}.`);
    for (const f of absent) console.error(`::error::Edge function ${f} is not deployed on ${label}.`);
    if (missing.length || absent.length) process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    console.error(`::error::${err.message}`);
    process.exit(1);
  });
}
