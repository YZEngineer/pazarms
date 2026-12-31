import { listPage, Where } from '@/lib/catalog.ts';
import { APPS, isApp, many, pool } from '@/lib/db.ts';
import { admin, paging } from '@/lib/http.ts';
import { clean, contains, pattern } from '@/lib/text.ts';

export const GET = admin(async ({ query }) => {
  const w = new Where(), status = query.get('status'), text = clean(query.get('q'));
  if (status && ['Pending', 'Active', 'Inactive'].includes(status)) w.add(n => `s.status = $${n}`, status);
  if (text) {
    // Owners' names and emails stay in their own app's database; the catalog doesn't have them.
    const byEmail = (await Promise.all(APPS.map(app => many<{ id: string }>(pool(app), `SELECT '${app}:' || s.id AS id FROM stores s JOIN users u ON u.id = s.owner_id WHERE ${contains('u.email', 1)} LIMIT 500`, [pattern(text)])))).flat();
    w.add(n => `${contains('s.name', n)} OR s.source || ':' || s.source_store_id = ANY($${n + 1})`, pattern(text), byEmail.map(x => x.id));
  }
  const page = await listPage<{ source: string; sourceStoreId: string }>(`s.id, s.source, s.source_store_id AS "sourceStoreId", s.name, s.slug, s.city, s.phone, s.status, s.created_at AS "createdAt",
    (SELECT count(*) FROM products p WHERE p.store_id = s.id) AS "productCount"`, 'stores s', w, 's.created_at DESC, s.id', paging(query));
  const owners = (await Promise.all(APPS.map(app => many<{ id: string; ownerName: string; ownerEmail: string }>(pool(app),
    'SELECT s.id::text AS id, u.full_name AS "ownerName", u.email AS "ownerEmail" FROM stores s JOIN users u ON u.id = s.owner_id WHERE s.id::text = ANY($1)', [page.items.filter(s => s.source === app).map(s => s.sourceStoreId)])))).flat();
  const byStore = new Map(owners.map(o => [o.id, o]));
  return { ...page, items: page.items.map(({ sourceStoreId, ...s }) => {
    const o = isApp(s.source) ? byStore.get(sourceStoreId) : undefined;
    return { ...s, sellerStoreId: isApp(s.source) ? sourceStoreId : null, ownerName: o?.ownerName ?? null, ownerEmail: o?.ownerEmail ?? null };
  }) };
});
