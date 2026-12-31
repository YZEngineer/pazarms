import { many, one, pool, run, type Tx } from './db.ts';
import { limit, near, notFound, paging, type Near } from './http.ts';
import { clean, contains, pattern, slugify } from './text.ts';

// ---- writing: the only way into the catalog, used by our own store app and by programs with a key ----

export interface StoreInput { name: string; description: string | null; phone: string | null; city: string; address: string | null; latitude: number | null; longitude: number | null; logoUrl: string | null }
export interface ProductInput { id: string; name: string; description: string | null; price: number | null; isAvailable: boolean; imageUrls: string[]; categoryIds: number[]; createdAt?: string; promotedUntil?: Date | null }

/** Adds or updates a store and returns its catalog id. A new store waits for approval, unless the admin chose automatic approval; an update never changes its status or address. */
export async function putStore(c: Tx, source: string, sourceId: string, s: StoreInput): Promise<string> {
  const values = [source, sourceId, s.name, s.description, s.phone, s.city, s.address, s.latitude, s.longitude, s.logoUrl];
  const old = await one<{ id: string }>(c, `UPDATE stores SET name = $3, description = $4, phone = $5, city = $6, address = $7, latitude = $8, longitude = $9, logo_url = $10, updated_at = now()
    WHERE source = $1 AND source_store_id = $2 RETURNING id`, values);
  if (old) return old.id;
  const slug = slugify(s.name);
  const added = await one<{ id: string }>(c, `INSERT INTO stores (source, source_store_id, name, description, phone, city, address, latitude, longitude, logo_url, status, slug)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CASE WHEN (SELECT auto_approve FROM settings) THEN 'Active' ELSE 'Pending' END, CASE WHEN EXISTS (SELECT 1 FROM stores WHERE slug = $11) THEN $11 || '-' || substr(md5(random()::text), 1, 6) ELSE $11 END) RETURNING id`, [...values, slug]);
  return added!.id;
}

export const findStore = async (c: Tx, source: string, sourceId: string) =>
  (await one<{ id: string }>(c, 'SELECT id FROM stores WHERE source = $1 AND source_store_id = $2', [source, sourceId]))?.id;

/** Adds or replaces products by their id in the source app. Categories that don't exist are left out. */
export async function putProducts(c: Tx, storeId: string, items: ProductInput[]) {
  if (!items.length) return;
  const rows = await many<{ id: string; key: string }>(c, `
    INSERT INTO products (store_id, source_product_id, name, description, price, is_available, created_at, promoted_until)
    SELECT $1, x.id, x.name, x.description, x.price, x."isAvailable", coalesce(x."createdAt", now()), x."promotedUntil"
    FROM jsonb_to_recordset($2::jsonb) AS x(id text, name text, description text, price numeric, "isAvailable" boolean, "createdAt" timestamptz, "promotedUntil" timestamptz)
    ON CONFLICT (store_id, source_product_id) DO UPDATE SET name = excluded.name, description = excluded.description, price = excluded.price, is_available = excluded.is_available, promoted_until = excluded.promoted_until, updated_at = now()
    RETURNING id, source_product_id AS key`, [storeId, JSON.stringify(items)]);
  const ids = new Map(rows.map(r => [r.key, r.id])), all = [...ids.values()];
  await run(c, 'DELETE FROM product_images WHERE product_id = ANY($1)', [all]);
  await run(c, 'DELETE FROM product_categories WHERE product_id = ANY($1)', [all]);
  const images = items.flatMap(p => p.imageUrls.map((url, position) => ({ product: ids.get(p.id), position, url })));
  if (images.length) await run(c, 'INSERT INTO product_images (product_id, position, url) SELECT product, position, url FROM jsonb_to_recordset($1::jsonb) AS x(product uuid, position int, url text)', [JSON.stringify(images)]);
  const categories = items.flatMap(p => [...new Set(p.categoryIds)].map(category => ({ product: ids.get(p.id), category })));
  if (categories.length) await run(c, 'INSERT INTO product_categories (product_id, category_id) SELECT x.product, k.id FROM jsonb_to_recordset($1::jsonb) AS x(product uuid, category int) JOIN categories k ON k.id = x.category', [JSON.stringify(categories)]);
}
export const dropProducts = (c: Tx, storeId: string, sourceIds: string[]) =>
  sourceIds.length ? run(c, 'DELETE FROM products WHERE store_id = $1 AND source_product_id = ANY($2)', [storeId, sourceIds]) : Promise.resolve(0);

// ---- reading ----

export const categories = () => many<{ id: number; name: string; nameTr: string | null; slug: string; sortOrder: number }>(pool('catalog'),
  'SELECT id, name, name_tr AS "nameTr", slug, sort_order AS "sortOrder" FROM categories ORDER BY sort_order, name');

/** For the public site: with its fixed picture and the number of products visitors can see. */
export const publicCategories = () => many(pool('catalog'), `SELECT k.id, k.name, k.name_tr AS "nameTr", k.slug, k.sort_order AS "sortOrder", count(p.id) AS "productCount",
  '/kinds/' || k.picture || '.webp' AS "imageUrl"
  FROM categories k LEFT JOIN product_categories pc ON pc.category_id = k.id
  LEFT JOIN (SELECT p.id FROM products p JOIN stores s ON s.id = p.store_id WHERE s.status = 'Active') p ON p.id = pc.product_id
  GROUP BY k.id ORDER BY k.sort_order, k.name`);

/** Collects WHERE conditions with numbered parameters. */
export class Where {
  readonly args: unknown[] = [];
  private readonly parts: string[] = [];
  add(sql: string | ((n: number) => string), ...values: unknown[]) {
    const n = this.args.length + 1;
    this.args.push(...values);
    this.parts.push(typeof sql === 'string' ? sql : sql(n));
    return this;
  }
  get sql() { return this.parts.length ? 'WHERE ' + this.parts.map(p => `(${p})`).join(' AND ') : ''; }
}

// least() skips NULL, so a shop without a location needs the CASE to get no distance.
const distance = (n: number) => `CASE WHEN s.latitude IS NOT NULL THEN 12742 * asin(sqrt(least(1, power(sin(radians(s.latitude - $${n}) / 2), 2) + cos(radians($${n})) * cos(radians(s.latitude)) * power(sin(radians(s.longitude - $${n + 1}) / 2), 2)))) END`;
const within = (w: Where, at: Near | null) => { if (at?.km) w.add(n => `s.latitude IS NOT NULL AND ${distance(n)} <= $${n + 2}`, at.lat, at.lng, at.km); };
const page = <T>(items: T[], total: number, p: { page: number; size: number }) => ({ items, total, pageNumber: p.page, pageSize: p.size });
export async function listPage<T extends object>(columns: string, from: string, w: Where, order: string, p: { page: number; size: number; offset: number }, extra: unknown[] = []) {
  const db = pool('catalog'), n = w.args.length + extra.length;
  const [count, items] = await Promise.all([
    one<{ n: number }>(db, `SELECT count(*) AS n FROM ${from} ${w.sql}`, w.args),
    many<T>(db, `SELECT ${columns} FROM ${from} ${w.sql} ORDER BY ${order} LIMIT $${n + 1} OFFSET $${n + 2}`, [...w.args, ...extra, p.size, p.offset]),
  ]);
  return page(items, count!.n, p);
}

export const cities = async () => (await many<{ city: string }>(pool('catalog'), `SELECT DISTINCT city FROM stores WHERE status = 'Active' ORDER BY city`)).map(x => x.city);

export function publicStores(q: URLSearchParams) {
  const at = near(q), w = new Where().add(`s.status = 'Active'`);
  const text = clean(q.get('q')), city = clean(q.get('city'));
  if (text) w.add(n => `${contains('s.name', n)} OR ${contains('s.description', n)}`, pattern(text));
  if (city) w.add(n => `s.city = $${n}`, city);
  within(w, at);
  const d = at ? distance(w.args.length + 1) : null;
  return listPageWithDistance(w, at, d, q);
}
async function listPageWithDistance(w: Where, at: Near | null, d: string | null, q: URLSearchParams) {
  const columns = `s.name, s.slug, s.description, s.city, s.logo_url AS "logoUrl", (SELECT count(*) FROM products p WHERE p.store_id = s.id) AS "productCount",
    ARRAY(SELECT i.url FROM products p JOIN product_images i ON i.product_id = p.id AND i.position = 0 WHERE p.store_id = s.id ORDER BY p.is_available DESC, p.created_at DESC LIMIT 4) AS "imageUrls", ${d ? `round((${d})::numeric, 1)` : 'NULL'} AS "distanceKm"`;
  return listPage(columns, 'stores s', w, d ? `${d} ASC NULLS LAST, s.id` : 's.created_at DESC, s.id', paging(q), at ? [at.lat, at.lng] : []);
}

const PROFILE = `s.name, s.slug, s.description, s.phone, s.city, s.address, s.latitude, s.longitude, s.logo_url AS "logoUrl"`;
export async function publicStore(slug: string) {
  const s = await one(pool('catalog'), `SELECT ${PROFILE} FROM stores s WHERE s.slug = $1 AND s.status = 'Active'`, [slug.replaceAll('\0', '')]);
  if (!s) throw notFound();
  return s;
}

/** Promotion adds a mark and a place on the front page. It never changes the order of search results. */
const PROMOTED = `coalesce(p.promoted_until > now(), false)`;
export function publicProducts(q: URLSearchParams) {
  const w = new Where().add(`s.status = 'Active'`);
  const text = clean(q.get('q')), store = clean(q.get('store')), city = clean(q.get('city')), category = clean(q.get('category'));
  const min = limit(q, 'minPrice'), max = limit(q, 'maxPrice');
  if (store) w.add(n => `s.slug = $${n}`, store);
  if (city) w.add(n => `s.city = $${n}`, city);
  const at = near(q);
  within(w, at);
  let first = ''; // what the visitor typed: names before descriptions
  if (text) w.add(n => { first = `CASE WHEN ${contains('p.name', n)} THEN 0 ELSE 1 END, `; return `${contains('p.name', n)} OR ${contains('p.description', n)}`; }, pattern(text));
  if (category) w.add(n => `EXISTS (SELECT 1 FROM product_categories pc JOIN categories k ON k.id = pc.category_id WHERE pc.product_id = p.id AND k.slug = $${n})`, category);
  // A price filter leaves out products without a price: we can't say they match.
  if (min !== null) w.add(n => `p.price >= $${n}`, min);
  if (max !== null) w.add(n => `p.price <= $${n}`, max);
  if (q.get('available') === 'true') w.add('p.is_available');
  if (q.get('promoted') === 'true') w.add(`p.is_available AND ${PROMOTED}`);
  const d = at ? distance(w.args.length + 1) : null;
  // Nearest shop first, and the cheapest first among products of the same shop.
  const order = { near: d && `${d} ASC NULLS LAST, p.price ASC NULLS LAST`, price: 'p.price ASC NULLS LAST', '-price': 'p.price DESC NULLS LAST' }[q.get('sort') ?? ''] ?? `${first}p.created_at DESC`;
  return listPage(`p.id, p.name, p.price, p.is_available AS "isAvailable", ${PROMOTED} AS "isPromoted", ${FIRST_IMAGE}, s.name AS "storeName", s.slug AS "storeSlug", s.city, s.address, s.phone, s.latitude, s.longitude, ${d ? `round((${d})::numeric, 1)` : 'NULL'} AS "distanceKm"`, 'products p JOIN stores s ON s.id = p.store_id', w, `${order}, p.id`, paging(q), at ? [at.lat, at.lng] : []);
}
export const FIRST_IMAGE = `(SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY position LIMIT 1) AS "imageUrl"`;
export const ALL_IMAGES = `ARRAY(SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY position) AS "imageUrls"`;

export async function publicProduct(id: string) {
  const db = pool('catalog');
  const p = await one<{ storeId: string }>(db, `SELECT p.id, p.name, p.description, p.price, p.is_available AS "isAvailable", p.store_id AS "storeId", ${ALL_IMAGES}
    FROM products p JOIN stores s ON s.id = p.store_id WHERE p.id = $1 AND s.status = 'Active'`, [id]);
  if (!p) throw notFound();
  const { storeId, ...product } = p;
  const [store, cats] = await Promise.all([
    one(db, `SELECT ${PROFILE} FROM stores s WHERE s.id = $1`, [storeId]),
    many(db, 'SELECT k.id, k.name, k.name_tr AS "nameTr", k.slug, k.sort_order AS "sortOrder" FROM product_categories pc JOIN categories k ON k.id = pc.category_id WHERE pc.product_id = $1 ORDER BY k.sort_order, k.name', [id]),
  ]);
  return { ...product, categories: cats, store };
}
