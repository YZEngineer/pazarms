import { pool, run } from '@/lib/db.ts';
import { admin, noContent, notFound, uuid } from '@/lib/http.ts';

/** Stops a key for good. It stays in the list, so the admin can see what it was. */
export const DELETE = admin<{ id: string }>(async ({ params }) => {
  if (!await run(pool('catalog'), 'UPDATE api_keys SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [uuid(params.id)])) throw notFound();
  return noContent();
});
