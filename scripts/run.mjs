// Runs one command for the five apps together: dev, build, start or typecheck. Ctrl+C stops them all.
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { database, next, root, schemaDatabase, settings } from './env.mjs';

const PORTS = { api: 4400, shop: 4401, owner: 4402, admin: 4403, pazar: 4404 };
const command = process.argv[2], serving = command === 'dev' || command === 'start';

// On Railway every app is its own service, named like @bulut/api: build and run only that one,
// and reach the others over the private network. A variable set on the service wins.
const service = process.env.RAILWAY_SERVICE_NAME?.split('/').pop();
const only = Object.hasOwn(PORTS, service ?? '') ? service : undefined;
if (only) for (const [name, app] of [['API_URL', 'api'], ['OWNER_URL', 'owner'], ['ADMIN_URL', 'admin'], ['PAZAR_URL', 'pazar']]) process.env[name] ??= `http://bulut${app}.railway.internal:${PORTS[app]}`;
const apps = only ? [only] : Object.keys(PORTS);
// The shop is the public one and listens where Railway says; the others keep the ports the private addresses use.
const address = app => only ? ['-H', '::', '-p', String(app === 'shop' ? process.env.PORT || PORTS.shop : PORTS[app])] : ['-H', '127.0.0.1', '-p', String(PORTS[app])];

const env = { ...process.env };
if (serving && apps.includes('api')) {
  const s = settings();
  if (s.SUPABASE_DATABASE_URL) {
    Object.assign(env, {
      SIMPLE_DATABASE_URL: schemaDatabase(s.SUPABASE_DATABASE_URL, 'bulut_simple'),
      CATALOG_DATABASE_URL: schemaDatabase(s.SUPABASE_DATABASE_URL, 'bulut_catalog'),
      PAZAR_DATABASE_URL: schemaDatabase(s.SUPABASE_DATABASE_URL, 'bulut_pazar'),
      DATABASE_SCHEMA_MODE: '1',
      STORAGE_ROOT: path.join(root, 'storage'), ADMIN_EMAIL: s.ADMIN_EMAIL, ADMIN_PASSWORD: s.ADMIN_PASSWORD, DEMO_PASSWORD: s.DEMO_PASSWORD
    });
  } else {
    Object.assign(env, { SIMPLE_DATABASE_URL: database(s.DB_PASSWORD, 'bulut_simple'), CATALOG_DATABASE_URL: database(s.DB_PASSWORD, 'bulut_catalog'), PAZAR_DATABASE_URL: database(s.DB_PASSWORD, 'bulut_pazar'),
      STORAGE_ROOT: path.join(root, 'storage'), ADMIN_EMAIL: s.ADMIN_EMAIL, ADMIN_PASSWORD: s.ADMIN_PASSWORD, DEMO_PASSWORD: s.DEMO_PASSWORD });
    if (spawnSync('docker', ['compose', 'up', '-d', '--wait'], { cwd: root, stdio: 'inherit' }).status) throw new Error('The database did not start. Is Docker running?');
  }
}
const args = app => command === 'typecheck' ? [path.join(root, 'node_modules/typescript/bin/tsc'), '-p', '.'] : [next, command, ...(serving ? address(app) : [])];
const jobs = apps.map(app => {
  // Only the API gets the passwords.
  const own = app === 'api' ? env : process.env;
  const p = spawn(process.execPath, args(app), { cwd: path.join(root, 'apps', app), env: own, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const s of [p.stdout, p.stderr]) s.on('data', d => process.stdout.write(String(d).replace(/^(?=.)/gm, `${app.padEnd(5)} | `)));
  return { app, p, done: new Promise(r => p.on('exit', code => r(code ?? 1))) };
});
const stop = () => jobs.forEach(j => j.p.kill());
process.on('SIGINT', stop).on('SIGTERM', stop);
if (serving) {
  if (!only) console.log('\nEverything: http://localhost:4401  (/owner for store owners, /pazar for stores that count stock, /admin for the admin)\n');
  await Promise.race(jobs.map(j => j.done));
  stop();
  process.exitCode = 1;
} else {
  const codes = await Promise.all(jobs.map(j => j.done));
  jobs.forEach((j, i) => { if (codes[i]) console.error(`${j.app} failed`); });
  process.exitCode = codes.some(Boolean) ? 1 : 0;
}
