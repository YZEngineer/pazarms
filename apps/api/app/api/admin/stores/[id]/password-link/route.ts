import { passwordLink } from '@/lib/auth.ts';
import { isApp, one, pool } from '@/lib/db.ts';
import { admin, notFound, uuid } from '@/lib/http.ts';
import { ownerOf } from '@/lib/products.ts';

export const POST = admin<{ id: string }>(async ({ params }) => {
  const s = await one<{ id: string; source: string }>(pool('catalog'), 'SELECT source_store_id AS id, source FROM stores WHERE id = $1', [uuid(params.id)]);
  if (!s || !isApp(s.source)) throw notFound(); // sellers in other programs have no account here
  return passwordLink(await ownerOf('store', s.id));
});
