import { putStore } from '@/lib/catalog.ts';
import { pool, run, tx } from '@/lib/db.ts';
import { Fields, json, noContent, notFound, writer } from '@/lib/http.ts';
import { storeFields } from '@/lib/store-fields.ts';
import { imageAddress, sourceId, stored } from '@/lib/v1.ts';

type P = { storeId: string };
export const PUT = writer<P>(async ({ req, key, params }) => {
  const id = sourceId(params.storeId), f = new Fields(await json(req)), s = storeFields(f), logoUrl = imageAddress(f, 'logoUrl', f.text('logoUrl', 500));
  f.check();
  await tx('catalog', c => putStore(c, key.source, id, { ...s, logoUrl }));
  return stored(key.source, id);
});
export const DELETE = writer<P>(async ({ key, params }) => {
  if (!await run(pool('catalog'), 'DELETE FROM stores WHERE source = $1 AND source_store_id = $2', [key.source, sourceId(params.storeId)])) throw notFound();
  return noContent();
});
