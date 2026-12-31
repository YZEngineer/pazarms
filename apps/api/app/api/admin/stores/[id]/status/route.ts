import { pool, run } from '@/lib/db.ts';
import { admin, HttpError, json, noContent, notFound, uuid } from '@/lib/http.ts';
import { T } from '@/lib/lang.ts';

export const PUT = admin<{ id: string }>(async ({ req, params }) => {
  const { status } = await json(req);
  if (status !== 'Active' && status !== 'Inactive') throw new HttpError(400, T('الحالة غير صحيحة', 'Durum geçersiz'));
  if (!await run(pool('catalog'), 'UPDATE stores SET status = $2, updated_at = now() WHERE id = $1', [uuid(params.id), status])) throw notFound();
  return noContent();
});
