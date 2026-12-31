import { ALL_IMAGES, findStore, listPage, putProducts, Where, type ProductInput } from './catalog.ts';
import { one, pool, tx } from './db.ts';
import { Fields, HttpError, paging } from './http.ts';
import { clean } from './text.ts';

/** An id chosen by the other program. */
export function sourceId(value: string, field = 'id'): string {
  const s = clean(value);
  if (!s || s.length > 100) throw new HttpError(400, undefined, { [field]: ['Must be 1 to 100 characters'] });
  return s;
}
export function imageAddress(f: Fields, field: string, url: string | null) {
  if (url && !(URL.canParse(url) && new URL(url).protocol === 'https:')) f.fail(field, 'Must be an https address');
  return url;
}
export function productInput(body: Record<string, unknown>, id: string, prefix = ''): ProductInput {
  const f = new Fields(body, prefix);
  const p = { id, name: f.required('name', 200), description: f.text('description', 4000), price: f.price(), isAvailable: f.bool('isAvailable', true), categoryIds: f.ids('categoryIds') };
  const imageUrls = f.list('imageUrls', 8).map(u => {
    if (typeof u !== 'string' || u.length > 500) { f.fail('imageUrls', 'Must be https addresses of up to 500 characters'); return ''; }
    return imageAddress(f, 'imageUrls', u) ?? '';
  });
  f.check();
  return { ...p, imageUrls };
}
export const save = (source: string, storeId: string, items: ProductInput[]) => tx('catalog', async c => {
  const store = await findStore(c, source, storeId);
  if (!store) throw new HttpError(404, 'Send the store first: PUT /api/v1/stores/{storeId}');
  await putProducts(c, store, items);
});

const STORE = `s.id, s.source, s.source_store_id AS "sourceStoreId", s.name, s.slug, s.description, s.phone, s.city, s.address, s.latitude, s.longitude, s.logo_url AS "logoUrl", s.status, s.created_at AS "createdAt", s.updated_at AS "updatedAt"`;
export const stored = (source: string, id: string) => one(pool('catalog'), `SELECT ${STORE} FROM stores s WHERE s.source = $1 AND s.source_store_id = $2`, [source, id]) as Promise<object>;

function common(q: URLSearchParams, updated: string) {
  const w = new Where(), source = clean(q.get('source')), status = clean(q.get('status')), since = clean(q.get('updatedSince'));
  if (source) w.add(n => `s.source = $${n}`, source);
  if (status) w.add(n => `s.status = $${n}`, status);
  if (since) {
    const date = new Date(since);
    if (Number.isNaN(date.getTime())) throw new HttpError(400, undefined, { updatedSince: ['Must be a date such as 2026-12-31T00:00:00Z'] });
    w.add(n => `${updated} >= $${n}`, date);
  }
  return w;
}
export const exportStores = async (q: URLSearchParams) => listPage(STORE, 'stores s', common(q, 's.updated_at'), 's.updated_at, s.id', paging(q, 100, 200));
export async function exportProducts(q: URLSearchParams) {
  const w = common(q, 'p.updated_at'), store = clean(q.get('store'));
  if (store) w.add(n => `s.slug = $${n}`, store);
  return listPage(`p.id, p.source_product_id AS "sourceProductId", p.name, p.description, p.price, p.is_available AS "isAvailable", ${ALL_IMAGES},
    ARRAY(SELECT category_id FROM product_categories k WHERE k.product_id = p.id ORDER BY category_id) AS "categoryIds",
    s.id AS "storeId", s.source, s.source_store_id AS "sourceStoreId", s.slug AS "storeSlug", s.status AS "storeStatus", p.created_at AS "createdAt", p.updated_at AS "updatedAt"`,
    'products p JOIN stores s ON s.id = p.store_id', w, 'p.updated_at, p.id', paging(q, 100, 200));
}
