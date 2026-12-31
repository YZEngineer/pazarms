import { dropProducts, findStore } from '@/lib/catalog.ts';
import { tx } from '@/lib/db.ts';
import { json, noContent, notFound, writer } from '@/lib/http.ts';
import { productInput, save, sourceId } from '@/lib/v1.ts';

type P = { storeId: string; productId: string };
export const PUT = writer<P>(async ({ req, key, params }) => {
  await save(key.source, sourceId(params.storeId), [productInput(await json(req), sourceId(params.productId))]);
  return { saved: 1 };
});
export const DELETE = writer<P>(async ({ key, params }) => {
  await tx('catalog', async c => {
    const store = await findStore(c, key.source, sourceId(params.storeId));
    if (!store || !await dropProducts(c, store, [sourceId(params.productId)])) throw notFound();
  });
  return noContent();
});
