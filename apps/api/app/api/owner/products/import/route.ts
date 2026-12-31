import { categories } from '@/lib/catalog.ts';
import { owner, upload } from '@/lib/http.ts';
import { importRows, myStoreId } from '@/lib/products.ts';
import { FIELDS, key, readSheet, type Columns } from '@/lib/sheet.ts';

export const POST = owner(async ({ req, user }) => {
  const storeId = await myStoreId(user), { form, bytes } = await upload(req);
  const known = new Map<string, number>();
  const all = await categories();
  for (const c of all) known.set(key(c.name), c.id);
  for (const c of all) if (c.nameTr && !known.has(key(c.nameTr))) known.set(key(c.nameTr), c.id);

  const column = (f: string) => { const n = Number(form.get(f)); return Number.isInteger(n) && n > 0 && n <= 50 ? n : 0; };
  const chosen = form.has('name') ? Object.fromEntries(FIELDS.map(f => [f, column(f)])) as unknown as Columns : null;
  const { rows, warnings, headers, columns } = await readSheet(bytes, known, chosen, user.app === 'pazar');
  if (!rows) return { added: 0, updated: 0, warnings: [], headers, columns }; // nothing saved: the seller picks the columns
  return { ...await importRows(user.app, storeId, rows), warnings, headers: null, columns: null };
});
