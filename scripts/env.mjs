import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const root = path.resolve(import.meta.dirname, '..');
export function settings() {
  const file = path.join(root, '.env');
  if (!existsSync(file)) throw new Error('Copy .env.example to .env and fill it in first.');
  return Object.fromEntries(readFileSync(file, 'utf8').split(/\r?\n/).filter(l => /^\s*[^#\s].*=/.test(l)).map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
}
export const database = (password, name) => `postgres://bulut:${encodeURIComponent(password)}@127.0.0.1:5545/${name}`;
export const schemaDatabase = (url, schema) => {
  const connection = new URL(url);
  connection.searchParams.set('sslmode', 'require');
  connection.searchParams.set('uselibpqcompat', 'true');
  connection.searchParams.set('options', `-c search_path=${schema},public`);
  return connection.toString();
};
export const next = path.join(root, 'node_modules/next/dist/bin/next');
