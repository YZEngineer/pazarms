import { dropProducts, findStore, putProducts, putStore, type ProductInput } from './catalog.ts';
import { APPS, many, one, pool, run, tx, type App, type Tx } from './db.ts';
import { imageUrl } from './images.ts';

const BATCH = 500;

/** Notes that something must reach the catalog. Call it in the transaction that makes the change. */
export const touch = (c: Tx, storeId: string, productIds: (string | null)[]) =>
  run(c, 'INSERT INTO outbox (store_id, product_id) SELECT $1, unnest($2::uuid[])', [storeId, productIds]);

/**
 * Sends a store's waiting changes to the catalog. It sends the current state, not the change itself, so order
 * and repeats don't matter: if it stops halfway, the rows stay and the same state is sent again.
 */
async function deliver(app: App, storeId: string) {
  await tx(app, async c => {
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [storeId]);
    for (;;) {
      const rows = await many<{ id: number; product: string | null }>(c, 'SELECT id, product_id AS product FROM outbox WHERE store_id = $1 ORDER BY id LIMIT $2', [storeId, BATCH]);
      if (!rows.length) return;
      const ids = [...new Set(rows.flatMap(r => r.product ?? []))];
      const store = await one<{ name: string; description: string | null; phone: string | null; city: string; address: string | null; latitude: number | null; longitude: number | null; logo: string | null }>(c,
        'SELECT name, description, phone, city, address, latitude, longitude, logo_path AS logo FROM stores WHERE id = $1', [storeId]);
      const products = await many<ProductInput & { paths: string[] }>(c, `SELECT p.id, p.name, p.description, p.price, p.is_available AS "isAvailable", p.created_at AS "createdAt",
        (SELECT max(starts_at) + interval '24 hours' FROM promotions r WHERE r.product_id = p.id) AS "promotedUntil",
        ARRAY(SELECT path::text FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order) AS paths, ARRAY(SELECT category_id FROM product_categories k WHERE k.product_id = p.id) AS "categoryIds"
        FROM products p WHERE p.id = ANY($1)`, [ids]);
      if (store) await tx('catalog', async k => {
        const known = rows.some(r => r.product === null) ? undefined : await findStore(k, app, storeId);
        const id = known ?? await putStore(k, app, storeId, { ...store, logoUrl: imageUrl(store.logo) });
        await putProducts(k, id, products.map(({ paths, ...p }) => ({ ...p, imageUrls: paths.map(x => imageUrl(x)!) })));
        const kept = new Set(products.map(p => p.id));
        await dropProducts(k, id, ids.filter(x => !kept.has(x)));
      });
      else await run(pool('catalog'), 'DELETE FROM stores WHERE source = $1 AND source_store_id = $2', [app, storeId]); // its products go with it
      await run(c, 'DELETE FROM outbox WHERE id = ANY($1)', [rows.map(r => r.id)]);
    }
  });
}

/** Delivers now. When the catalog can't be reached the change waits, and `retry` sends it later. */
export async function publish(app: App, storeId: string) {
  try { await deliver(app, storeId); }
  catch (e) {
    console.error(`Store ${storeId} is waiting to reach the catalog:`, (e as Error).message);
    await run(pool(app), `UPDATE outbox SET attempts = attempts + 1, last_error = $2, next_attempt_at = now() + least(interval '5 minutes', interval '2 seconds' * power(2, least(attempts, 10)))
      WHERE store_id = $1`, [storeId, String((e as Error).message).slice(0, 500)]).catch(() => {});
  }
}

export async function retry() {
  for (const app of APPS) {
    const due = await many<{ id: string }>(pool(app), 'SELECT store_id AS id FROM outbox GROUP BY store_id HAVING max(next_attempt_at) <= now() ORDER BY min(id) LIMIT 50');
    for (const s of due) await publish(app, s.id);
  }
}
export const waiting = async () => (await Promise.all(APPS.map(app => one<{ n: number }>(pool(app), 'SELECT count(DISTINCT (store_id, product_id)) AS n FROM outbox')))).reduce((n, x) => n + x!.n, 0);
