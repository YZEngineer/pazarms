import { saveCategory } from '@/lib/categories.ts';
import { isForeignKey, pool, run } from '@/lib/db.ts';
import { admin, HttpError, intId, json, noContent, notFound } from '@/lib/http.ts';
import { T } from '@/lib/lang.ts';

type P = { id: string };
export const PUT = admin<P>(async ({ req, params }) => saveCategory(intId(params.id), await json(req)));

export const DELETE = admin<P>(async ({ params }) => {
  try { if (!await run(pool('catalog'), 'DELETE FROM categories WHERE id = $1', [intId(params.id)])) throw notFound(); }
  catch (e) {
    if (isForeignKey(e)) throw new HttpError(409, T('التصنيف مستخدم في منتجات، ما بينحذف', 'Kategori ürünlerde kullanılıyor, silinemez'));
    throw e;
  }
  return noContent();
});
