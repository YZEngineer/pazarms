import pg from 'pg';

// numeric and bigint arrive as text by default; our values fit a JavaScript number.
pg.types.setTypeParser(1700, Number);
pg.types.setTypeParser(20, Number);

/** The store apps: simple has no quantities, pazar counts stock. Each has its own database, and its name marks its stores in the catalog. */
export type App = 'simple' | 'pazar';
export const APPS: App[] = ['simple', 'pazar'];
export const isApp = (s: string | null): s is App => APPS.includes(s as App);
/** A seller: the app they belong to and their id there. Ids alone never say whose data it is. */
export interface Seller { app: App; id: string }
/** catalog: what the public site shows, from every app. */
export type DbName = App | 'catalog';
export type Tx = pg.PoolClient;

const VARS: Record<DbName, string> = { simple: 'SIMPLE_DATABASE_URL', pazar: 'PAZAR_DATABASE_URL', catalog: 'CATALOG_DATABASE_URL' };
const shared = globalThis as { bulutPools?: Partial<Record<DbName, pg.Pool>> };

export function pool(name: DbName): pg.Pool {
  const pools = (shared.bulutPools ??= {});
  if (!pools[name]) {
    const connectionString = process.env[VARS[name]];
    if (!connectionString) throw new Error(`Set ${VARS[name]} (see README).`);
    const p = new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 5000 });
    p.on('error', e => console.error(`Idle ${name} connection failed:`, e.message));
    pools[name] = p;
  }
  return pools[name]!;
}

type Row = pg.QueryResultRow;
export type Queryable = pg.Pool | Tx;
export const many = async <T extends Row>(db: Queryable, sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows;
export const one = async <T extends Row>(db: Queryable, sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0] as T | undefined;
/** Runs a change and returns how many rows it touched. */
export const run = async (db: Queryable, sql: string, args: unknown[] = []) => (await db.query(sql, args)).rowCount ?? 0;

export async function tx<T>(name: DbName, work: (c: Tx) => Promise<T>): Promise<T> {
  const c = await pool(name).connect();
  let broken: Error | undefined;
  try {
    await c.query('BEGIN');
    const result = await work(c);
    await c.query('COMMIT');
    return result;
  } catch (e) {
    await c.query('ROLLBACK').catch(x => { broken = x; });
    throw e;
  } finally { c.release(broken); }
}

export const isUnique = (e: unknown) => (e as { code?: string })?.code === '23505';
export const isForeignKey = (e: unknown) => ['23503', '23001'].includes((e as { code?: string })?.code ?? '');
