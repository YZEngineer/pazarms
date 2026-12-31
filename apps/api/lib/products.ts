import { randomUUID } from 'node:crypto';
import { categories } from './catalog.ts';
import { APPS, isApp, isUnique, many, one, pool, run, tx, type App, type Queryable, type Seller } from './db.ts';
import { Fields, HttpError, MAX_QUANTITY, notFound, paging } from './http.ts';
import { deleteImages, imageUrl, saveImage } from './images.ts';
import { T } from './lang.ts';
import { type SheetRow } from './sheet.ts';
import { publish, touch } from './sync.ts';
import { clean, contains, pattern } from './text.ts';

// For an owner, the store always comes from the login, never from the request. The admin's routes find the owner first and then use the same functions,
// so the store app stays the only place where a seller's products change.

export async function myStoreId(owner: Seller): Promise<string> {
  const s = await one<{ id: string }>(pool(owner.app), 'SELECT id FROM stores WHERE owner_id = $1', [owner.id]);
  if (!s) throw new HttpError(409, T('أضف معلومات متجرك أولاً', 'Önce mağaza bilgilerini ekle'));
  return s.id;
}

export async function myStore(owner: Seller) {
  const s = await one<{ id: string; logo: string | null }>(pool(owner.app), 'SELECT id, name, description, phone, city, address, latitude, longitude, logo_path AS logo FROM stores WHERE owner_id = $1', [owner.id]);
  if (!s) return null;
  // Approval is decided in the catalog; a store that has not arrived there yet is simply waiting.
  const c = await one<{ slug: string; status: string }>(pool('catalog'), 'SELECT slug, status FROM stores WHERE source = $1 AND source_store_id = $2', [owner.app, s.id]).catch(() => undefined);
  const { id: _, logo, ...rest } = s;
  return { ...rest, logoUrl: imageUrl(logo), slug: c?.slug ?? null, status: c?.status ?? 'Pending' };
}

const COLUMNS = `p.id, p.name, p.description, p.price, p.is_available AS "isAvailable", p.updated_at AS "updatedAt",
  ARRAY(SELECT category_id FROM product_categories k WHERE k.product_id = p.id ORDER BY category_id) AS "categoryIds",
  coalesce((SELECT json_agg(json_build_object('id', i.id, 'url', '/media/' || i.path) ORDER BY i.sort_order) FROM product_images i WHERE i.product_id = p.id), '[]') AS images`;
const MINE = 'products p JOIN stores s ON s.id = p.store_id';
const columns = (app: App) => (app === 'pazar' ? `${COLUMNS}, p.barcode, p.quantity` : COLUMNS);
/** barcode and quantity: only in Pazar. */
export interface OwnerProduct { barcode?: string | null; quantity?: number; id: string; name: string; description: string | null; price: number | null; isAvailable: boolean; updatedAt: string; categoryIds: number[]; images: { id: string; url: string }[] }

const ONLY: Record<string, string | undefined> = { off: 'NOT p.is_available', noPrice: 'p.price IS NULL', noImage: 'NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = p.id)' };
export async function listMine(owner: Seller, q: URLSearchParams) {
  const p = paging(q), text = clean(q.get('q')), only = ONLY[q.get('only') ?? ''], args: unknown[] = [owner.id, ...(text ? [pattern(text), ...(owner.app === 'pazar' ? [text] : [])] : [])];
  const where = `WHERE s.owner_id = $1 ${text ? `AND (${contains('p.name', 2)}${owner.app === 'pazar' ? ' OR p.barcode = $3' : ''})` : ''} ${only ? `AND ${only}` : ''}`, db = pool(owner.app);
  const [total, items] = await Promise.all([
    one<{ n: number }>(db, `SELECT count(*) AS n FROM ${MINE} ${where}`, args),
    many<OwnerProduct>(db, `SELECT ${columns(owner.app)} FROM ${MINE} ${where} ORDER BY p.created_at DESC, p.id LIMIT $${args.length + 1} OFFSET $${args.length + 2}`, [...args, p.size, p.offset]),
  ]);
  return { items, total: total!.n, pageNumber: p.page, pageSize: p.size };
}
/** What the owner should look at first. */
export const summary = (owner: Seller) => one(pool(owner.app), `SELECT count(*) AS products, count(*) FILTER (WHERE p.is_available) AS available, count(*) FILTER (WHERE p.price IS NULL) AS "noPrice",
  count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = p.id)) AS "noImage" FROM ${MINE} WHERE s.owner_id = $1`, [owner.id]);
export async function getMine(owner: Seller, id: string, db: Queryable = pool(owner.app)) {
  const x = await one<OwnerProduct>(db, `SELECT ${columns(owner.app)} FROM ${MINE} WHERE s.owner_id = $1 AND p.id = $2`, [owner.id, id]);
  if (!x) throw notFound();
  return x;
}

export async function saveProduct(owner: Seller, id: string | null, body: Record<string, unknown>) {
  const old = id ? await getMine(owner, id) : null, storeId = await myStoreId(owner), f = new Fields(body);
  const name = f.required('name', 200), description = f.text('description', 4000), price = f.price(), available = f.bool('isAvailable', true);
  // What is left out stays as it was: the admin's form has neither.
  const stock = owner.app === 'pazar', barcode = stock ? ('barcode' in body ? f.text('barcode', 50) : old?.barcode ?? null) : null;
  if (stock) f.quantity();
  let ids = f.ids('categoryIds');
  // When the catalog can't be reached, save anyway: unknown categories are left out on arrival.
  const known = ids.length ? await categories().then(c => new Set(c.map(x => x.id)), () => null) : null;
  if (known) {
    ids = ids.filter(x => known.has(x) || !old?.categoryIds.includes(x)); // a category deleted since is dropped quietly
    if (ids.some(x => !known.has(x))) f.fail('categoryIds', T('التصنيف غير موجود', 'Kategori bulunamadı'));
  }
  f.check();
  const productId = id ?? randomUUID();
  try {
    await tx(owner.app, async c => {
      const changed = id
        ? await run(c, 'UPDATE products SET name = $3, description = $4, price = $5, is_available = $6, updated_at = now() WHERE id = $1 AND store_id = $2', [productId, storeId, name, description, price, available])
        : await run(c, 'INSERT INTO products (id, store_id, name, description, price, is_available) VALUES ($1, $2, $3, $4, $5, $6)', [productId, storeId, name, description, price, available]);
      if (!changed) throw notFound();
      // An edit that says nothing about the quantity leaves it alone, so it can't undo a sale made meanwhile.
      if (stock) await run(c, 'UPDATE products SET barcode = $2, quantity = coalesce($3, quantity) WHERE id = $1', [productId, barcode, body.quantity ?? null]);
      await run(c, 'DELETE FROM product_categories WHERE product_id = $1', [productId]);
      await run(c, 'INSERT INTO product_categories (product_id, category_id) SELECT $1, unnest($2::int[])', [productId, ids]);
      await touch(c, storeId, [productId]);
    });
  } catch (e) {
    if (!isUnique(e)) throw e;
    f.fail('barcode', T('هذا الباركود مستعمل لمنتج آخر', 'Bu barkod başka bir üründe kullanılıyor'));
    f.check();
  }
  await publish(owner.app, storeId);
  return getMine(owner, productId);
}

/** Adds what arrived or takes off what was sold. Counted by the database, so two sales at once both count. */
export async function changeQuantity(owner: Seller, id: string, body: Record<string, unknown>) {
  const { change } = body;
  if (typeof change !== 'number' || !Number.isInteger(change) || change === 0 || Math.abs(change) > MAX_QUANTITY) throw new HttpError(400, undefined, { change: [T('الكمية رقم صحيح', 'Miktar tam sayı olmalı')] });
  const product = await getMine(owner, id), storeId = await myStoreId(owner);
  await tx(owner.app, async c => {
    const now = await one<{ quantity: number }>(c, 'SELECT quantity FROM products WHERE id = $1 AND store_id = $2 FOR UPDATE', [product.id, storeId]);
    if (!now) throw notFound();
    const next = now.quantity + change;
    if (next < 0) throw new HttpError(409, T(`الكمية الموجودة ${now.quantity} فقط`, `Stokta yalnızca ${now.quantity} var`));
    if (next > MAX_QUANTITY) throw new HttpError(409, T('الكمية كبيرة جداً', 'Miktar çok büyük'));
    await run(c, 'UPDATE products SET quantity = $2, updated_at = now() WHERE id = $1', [product.id, next]);
    await touch(c, storeId, [product.id]);
  });
  await publish(owner.app, storeId);
  return getMine(owner, product.id);
}

export async function removeProduct(owner: Seller, id: string) {
  const product = await getMine(owner, id), storeId = await myStoreId(owner);
  await tx(owner.app, async c => {
    await run(c, 'DELETE FROM products WHERE id = $1 AND store_id = $2', [product.id, storeId]);
    await touch(c, storeId, [product.id]);
  });
  await publish(owner.app, storeId);
  await deleteImages(product.images.map(fileName));
}

const MAX_IMAGES = 8, fileName = (i: { url: string }) => i.url.slice('/media/'.length);
export async function addImage(owner: Seller, productId: string, bytes: Buffer) {
  const product = await getMine(owner, productId), storeId = await myStoreId(owner), name = await saveImage(bytes), id = randomUUID();
  try {
    await tx(owner.app, async c => {
      if (!await one(c, 'SELECT 1 FROM products WHERE id = $1 FOR UPDATE', [product.id])) throw notFound();
      const now = (await one<{ n: number; next: number }>(c, 'SELECT count(*) AS n, coalesce(max(sort_order) + 1, 0) AS next FROM product_images WHERE product_id = $1', [product.id]))!;
      if (now.n >= MAX_IMAGES) throw new HttpError(409, T(`الحد الأقصى ${MAX_IMAGES} صور للمنتج`, `Bir ürün için en fazla ${MAX_IMAGES} görsel`));
      await run(c, 'INSERT INTO product_images (id, product_id, path, sort_order) VALUES ($1, $2, $3, $4)', [id, product.id, name, now.next]);
      await touch(c, storeId, [product.id]);
    });
  } catch (e) { await deleteImages([name]); throw e; }
  await publish(owner.app, storeId);
  return { id, url: imageUrl(name) };
}
export async function removeImage(owner: Seller, productId: string, imageId: string) {
  const product = await getMine(owner, productId), image = product.images.find(i => i.id === imageId);
  if (!image) throw notFound();
  const storeId = await myStoreId(owner);
  await tx(owner.app, async c => {
    await run(c, 'DELETE FROM product_images WHERE id = $1', [image.id]);
    await touch(c, storeId, [product.id]);
  });
  await publish(owner.app, storeId);
  await deleteImages([fileName(image)]);
}

/** For the admin: whose product or store this is. Products sent by other programs are not here; they change in their own program. */
export async function ownerOf(what: 'product' | 'store', id: string): Promise<Seller> {
  for (const app of APPS) {
    const s = await one<{ owner: string }>(pool(app), what === 'store' ? 'SELECT owner_id AS owner FROM stores WHERE id = $1' : `SELECT s.owner_id AS owner FROM ${MINE} WHERE p.id = $1`, [id]);
    if (s) return { app, id: s.owner };
  }
  throw notFound();
}

/** For the admin: deletes a store with its products and pictures for good. The seller's account stays, and can open a new store. */
export async function removeStore(catalogId: string) {
  const s = await one<{ source: string; id: string }>(pool('catalog'), 'SELECT source, source_store_id AS id FROM stores WHERE id = $1', [catalogId]);
  if (!s) throw notFound();
  const { source: app } = s;
  if (!isApp(app)) { await run(pool('catalog'), 'DELETE FROM stores WHERE id = $1', [catalogId]); return; } // its program still has it, and can send it again
  const files = await tx(app, async c => {
    const store = await one<{ logo: string | null }>(c, 'SELECT logo_path AS logo FROM stores WHERE id = $1 FOR UPDATE', [s.id]);
    const images = await many<{ path: string }>(c, 'SELECT i.path FROM product_images i JOIN products p ON p.id = i.product_id WHERE p.store_id = $1', [s.id]);
    await run(c, 'DELETE FROM stores WHERE id = $1', [s.id]);
    await touch(c, s.id, [null]);
    return [...images.map(i => i.path), ...(store?.logo ? [store.logo] : [])];
  });
  await publish(app, s.id);
  await deleteImages(files);
}

/** Adds new products and updates those with the same barcode (Pazar) or name. Empty cells never erase what the seller already has. */
export async function importRows(app: App, storeId: string, rows: SheetRow[]) {
  const stock = app === 'pazar', result = await tx(app, async c => {
    await c.query('SELECT 1 FROM stores WHERE id = $1 FOR UPDATE', [storeId]); // two imports at once would add everything twice
    type Item = { id: string; name: string; description: string | null; price: number | null; available: boolean; created: string; fresh: boolean; categories: number[]; barcode: string | null; quantity: number };
    const mine = new Map<string, Item>(), codes = new Map<string, Item>(), touched = new Set<Item>(), now = Date.now();
    for (const x of await many<Item>(c, `SELECT id, name, description, price, is_available AS available, created_at AS created${stock ? ', barcode, quantity' : ", NULL AS barcode, 0 AS quantity"} FROM products WHERE store_id = $1 ORDER BY created_at DESC, id`, [storeId])) {
      const item = { ...x, fresh: false, categories: [] };
      if (!mine.has(x.name.toLowerCase())) mine.set(x.name.toLowerCase(), item);
      if (x.barcode) codes.set(x.barcode, item);
    }
    let added = 0;
    for (const r of rows) {
      const same = mine.get(r.name.toLowerCase());
      // The barcode decides. A product with this name and another barcode is a different product, such as a bigger bottle.
      let x = r.barcode ? codes.get(r.barcode) ?? (same?.barcode ? undefined : same) : same;
      if (!x) {
        // One millisecond apart, so the list keeps the order of the file.
        x = { id: randomUUID(), name: r.name, description: null, price: null, available: true, created: new Date(now - added++).toISOString(), fresh: true, categories: [], barcode: null, quantity: 0 };
        mine.set(r.name.toLowerCase(), x);
      }
      x.description = r.description ?? x.description;
      x.price = r.price ?? x.price;
      x.available = r.available ?? x.available;
      if (r.categoryId) x.categories.push(r.categoryId);
      x.quantity = r.quantity ?? x.quantity;
      if (r.barcode) { x.barcode = r.barcode; codes.set(r.barcode, x); }
      touched.add(x);
    }
    const items = [...touched], ids = items.map(x => x.id);
    await run(c, `INSERT INTO products (id, store_id, name, description, price, is_available, created_at)
      SELECT id, $1, name, description, price, available, created FROM jsonb_to_recordset($2::jsonb) AS x(id uuid, name text, description text, price numeric, available boolean, created timestamptz)
      ON CONFLICT (id) DO UPDATE SET description = excluded.description, price = excluded.price, is_available = excluded.is_available, updated_at = now()`, [storeId, JSON.stringify(items)]);
    if (stock) await run(c, 'UPDATE products p SET barcode = x.barcode, quantity = x.quantity FROM jsonb_to_recordset($1::jsonb) AS x(id uuid, barcode text, quantity int) WHERE p.id = x.id', [JSON.stringify(items)]);
    await run(c, 'INSERT INTO product_categories (product_id, category_id) SELECT product, category FROM jsonb_to_recordset($1::jsonb) AS x(product uuid, category int) ON CONFLICT DO NOTHING',
      [JSON.stringify(items.flatMap(x => x.categories.map(category => ({ product: x.id, category }))))]);
    await touch(c, storeId, ids);
    return { added, updated: items.filter(x => !x.fresh).length };
  });
  await publish(app, storeId);
  return result;
}
