import { Fields, HttpError, json, writer } from '@/lib/http.ts';
import { productInput, save, sourceId } from '@/lib/v1.ts';

const MAX = 500;
/** Many products at once. All are saved, or none when one is wrong. */
export const PUT = writer<{ storeId: string }>(async ({ req, key, params }) => {
  const f = new Fields(await json(req, 10_000_000)), list = f.list('products', MAX);
  if (!list.length) f.fail('products', `Send 1 to ${MAX} products`);
  f.check();
  const items = list.map((x, i) => {
    if (typeof x !== 'object' || x === null || Array.isArray(x)) throw new HttpError(400, undefined, { [`products[${i}]`]: ['Must be an object'] });
    const body = x as Record<string, unknown>;
    return productInput(body, sourceId(typeof body.id === 'number' ? String(body.id) : typeof body.id === 'string' ? body.id : '', `products[${i}].id`), `products[${i}].`);
  });
  if (new Set(items.map(x => x.id)).size !== items.length) throw new HttpError(400, 'The same product id appears twice');
  await save(key.source, sourceId(params.storeId), items);
  return { saved: items.length };
});
