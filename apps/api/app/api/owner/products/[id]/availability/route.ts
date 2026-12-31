import { run, tx } from '@/lib/db.ts';
import { Fields, json, noContent, notFound, owner, uuid } from '@/lib/http.ts';
import { getMine, myStoreId } from '@/lib/products.ts';
import { publish, touch } from '@/lib/sync.ts';

export const PATCH = owner<{ id: string }>(async ({ req, user, params }) => {
  const f = new Fields(await json(req)), available = f.bool('isAvailable', false);
  f.check();
  const { id } = await getMine(user, uuid(params.id)), storeId = await myStoreId(user);
  await tx(user.app, async c => {
    if (!await run(c, 'UPDATE products SET is_available = $3, updated_at = now() WHERE id = $1 AND store_id = $2', [id, storeId, available])) throw notFound();
    await touch(c, storeId, [id]);
  });
  await publish(user.app, storeId);
  return noContent();
});
