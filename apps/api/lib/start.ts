import { setup } from './setup.ts';

/** Database changes, the first admin, and the worker that keeps the catalog up to date. Without them the API must not run. */
export async function start() {
  try { await setup(); } catch (e) { console.error('The API could not start:', e); process.exit(1); }
}
