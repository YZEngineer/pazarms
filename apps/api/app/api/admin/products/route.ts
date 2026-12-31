import { FIRST_IMAGE, listPage, Where } from '@/lib/catalog.ts';
import { APPS } from '@/lib/db.ts';
import { admin, json, paging, uuid } from '@/lib/http.ts';
import { ownerOf, saveProduct } from '@/lib/products.ts';
import { clean, contains, pattern } from '@/lib/text.ts';

export const GET = admin(async ({ query }) => {
  const w = new Where(), text = clean(query.get('q'));
  if (text) w.add(n => `${contains('p.name', n)} OR ${contains('s.name', n)}`, pattern(text));
  return listPage(`p.id, CASE WHEN s.source IN (${APPS.map(a => `'${a}'`)}) THEN p.source_product_id END AS "sellerProductId", s.source, p.name, p.price, p.is_available AS "isAvailable", s.name AS "storeName", s.status AS "storeStatus", ${FIRST_IMAGE}, p.created_at AS "createdAt"`,
    'products p JOIN stores s ON s.id = p.store_id', w, 'p.created_at DESC, p.id', paging(query));
});

/** Adds a product to a seller's store. */
export const POST = admin(async ({ req }) => {
  const body = await json(req);
  return Response.json(await saveProduct(await ownerOf('store', uuid(String(body.storeId))), null, body), { status: 201 });
});
