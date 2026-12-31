// Builds the API, runs it against throwaway databases, tests it over HTTP, then drops them.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { globSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { database, next, root, settings } from '../scripts/env.mjs';

const api = path.join(root, 'apps/api'), password = settings().DB_PASSWORD, names = ['simple', 'catalog', 'pazar'].map(n => `test_${n}_${randomBytes(4).toString('hex')}`);
if (!process.argv.includes('--no-build') && spawnSync(process.execPath, [next, 'build'], { cwd: api, stdio: 'inherit' }).status) process.exit(1);
const port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const server = new pg.Client({ connectionString: database(password, 'postgres') });
await server.connect();
for (const n of names.slice(0, 2)) await server.query(`CREATE DATABASE ${n}`); // the API makes Pazar's own when it's missing
const storage = mkdtempSync(path.join(tmpdir(), 'bulut-test-'));
const env = { ...process.env, SIMPLE_DATABASE_URL: database(password, names[0]), CATALOG_DATABASE_URL: database(password, names[1]), PAZAR_DATABASE_URL: database(password, names[2]), STORAGE_ROOT: storage,
  ADMIN_EMAIL: 'admin@test.local', ADMIN_PASSWORD: 'test-password-123', AUTH_REQUESTS_PER_MINUTE: '10000', SYNC_INTERVAL_MS: '300', TEST_URL: `http://127.0.0.1:${port}` };
let log = '';
const app = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', String(port)], { cwd: api, env, stdio: ['ignore', 'pipe', 'pipe'] });
for (const s of [app.stdout, app.stderr]) s.on('data', d => { log += d; });
let code = 1;
try {
  for (let i = 0; ; i++) {
    if (await fetch(env.TEST_URL + '/health').then(r => r.ok, () => false)) break;
    if (i > 100 || app.exitCode !== null) throw new Error('The API did not start:\n' + log);
    await new Promise(r => setTimeout(r, 200));
  }
  code = 0;
  for (const files of ['test/*.test.ts', 'test/alone/*.test.ts']) { // the second group changes settings the first one counts on
    const tests = spawn(process.execPath, ['--test', '--test-reporter=spec', '--test-timeout=60000', ...globSync(files, { cwd: root })], { cwd: root, env, stdio: 'inherit' });
    code = (await new Promise(r => tests.on('exit', r))) ?? 1 ? 1 : code;
  }
  if (code) console.log('--- API log ---\n' + log.slice(-4000));
} finally {
  app.kill();
  await new Promise(r => (app.exitCode === null && app.signalCode === null ? app.on('exit', r) : r()));
  for (const n of names) await server.query(`DROP DATABASE IF EXISTS ${n} WITH (FORCE)`);
  await server.end();
  rmSync(storage, { recursive: true, force: true });
}
process.exit(code ?? 1);
