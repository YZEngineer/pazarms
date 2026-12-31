import { many, one, pool } from '@/lib/db.ts';
import { admin } from '@/lib/http.ts';
import { waiting } from '@/lib/sync.ts';

export const GET = admin(async () => {
  const db = pool('catalog');
  const [counts, topCategories, waitingChanges] = await Promise.all([
    one(db, `SELECT count(*) AS stores, count(*) FILTER (WHERE status = 'Pending') AS "pendingStores", count(*) FILTER (WHERE status = 'Active') AS "activeStores", count(*) FILTER (WHERE status = 'Inactive') AS "inactiveStores",
      (SELECT count(*) FROM products) AS products, (SELECT count(*) FROM products WHERE is_available) AS "availableProducts", (SELECT count(*) FROM categories) AS categories FROM stores`),
    many(db, 'SELECT k.name, k.name_tr AS "nameTr", count(*) AS products FROM product_categories pc JOIN categories k ON k.id = pc.category_id GROUP BY k.id ORDER BY count(*) DESC, k.name LIMIT 5'),
    waiting(),
  ]);
  return { ...counts, topCategories, waitingChanges };
});
