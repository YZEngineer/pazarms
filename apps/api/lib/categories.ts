import { isUnique, one, pool } from './db.ts';
import { Fields, notFound } from './http.ts';
import { T } from './lang.ts';
import { slugify } from './text.ts';

export async function saveCategory(id: number | null, body: Record<string, unknown>) {
  const f = new Fields(body), name = f.required('name', 80), nameTr = f.text('nameTr', 80);
  const order = f.number('sortOrder', -1_000_000, 1_000_000, T('القيمة غير صحيحة', 'Değer geçersiz')) ?? 0;
  f.check();
  const values = [name, nameTr, slugify(name), Math.trunc(order)], back = 'RETURNING id, name, name_tr AS "nameTr", slug, sort_order AS "sortOrder"';
  try {
    const c = id === null
      ? await one(pool('catalog'), `INSERT INTO categories (name, name_tr, slug, sort_order) VALUES ($1, $2, $3, $4) ${back}`, values)
      : await one(pool('catalog'), `UPDATE categories SET name = $1, name_tr = $2, slug = $3, sort_order = $4 WHERE id = $5 ${back}`, [...values, id]);
    if (!c) throw notFound();
    return c;
  } catch (e) {
    if (!isUnique(e)) throw e;
    f.fail('name', T('يوجد تصنيف بهذا الاسم', 'Bu adda bir kategori var'));
    f.check();
    throw e;
  }
}
