import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { hashPassword } from './auth.ts';
import { type DbName, many, one, pool, run, tx } from './db.ts';
import { demo } from './demo.ts';
import { retry } from './sync.ts';

async function migrate(name: DbName, folder: string = name) {
  const dir = path.join(/* turbopackIgnore: true */ process.cwd(), 'migrations', folder);
  await tx(name, async c => {
    await c.query('SELECT pg_advisory_xact_lock(7265)'); // two servers starting together must not both migrate
    await c.query('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await many<{ name: string }>(c, 'SELECT name FROM migrations')).map(x => x.name));
    for (const file of (await readdir(dir)).filter(f => f.endsWith('.sql')).sort()) {
      if (done.has(file)) continue;
      await c.query(await readFile(path.join(dir, file), 'utf8'));
      await run(c, 'INSERT INTO migrations (name) VALUES ($1)', [file]);
    }
  });
}

/** With one shared database (Supabase) each of the three is a schema. Without it, tables of the same name would meet in public. */
async function makeSchemas() {
  if (process.env.DATABASE_SCHEMA_MODE !== '1') return;
  for (const schema of ['bulut_simple', 'bulut_catalog', 'bulut_pazar']) await run(pool('simple'), `CREATE SCHEMA IF NOT EXISTS ${schema}`);
}

/** Servers that ran before Pazar don't have its database yet. */
async function makePazar() {
  if (process.env.DATABASE_SCHEMA_MODE === '1') return;
  const name = decodeURIComponent(new URL(process.env.PAZAR_DATABASE_URL ?? 'missing:').pathname.slice(1)); // without the setting, pool() says what to do
  if (!name || await one(pool('simple'), 'SELECT 1 FROM pg_database WHERE datname = $1', [name])) return;
  try { await run(pool('simple'), `CREATE DATABASE "${name.replaceAll('"', '""')}"`); }
  catch (e) { if (!['42P04', '23505'].includes((e as { code?: string }).code ?? '')) throw e; } // another server made it at the same moment
}

/** The first admin comes from the settings; later changes to them do nothing. */
async function firstAdmin() {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
  if (!email || !password || await one(pool('catalog'), 'SELECT 1 FROM admins LIMIT 1')) return;
  if (password.length < 12) throw new Error('ADMIN_PASSWORD must have at least 12 characters.');
  await run(pool('catalog'), 'INSERT INTO admins (id, email, full_name, password_hash) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [randomUUID(), email.trim().toLowerCase(), 'مدير المنصة', await hashPassword(password)]);
}

export async function setup() {
  await makeSchemas();
  await Promise.all([migrate('simple'), migrate('catalog'), makePazar().then(() => migrate('pazar', 'simple')).then(() => migrate('pazar'))]);
  await firstAdmin();
  await demo();
  const shared = globalThis as { bulutWorker?: NodeJS.Timeout };
  if (shared.bulutWorker) return;
  let busy = false;
  shared.bulutWorker = setInterval(async () => {
    if (busy) return;
    busy = true;
    try { await retry(); } catch (e) { console.error('Checking waiting changes failed:', (e as Error).message); } finally { busy = false; }
  }, Number(process.env.SYNC_INTERVAL_MS ?? 5000));
}
