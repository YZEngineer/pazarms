import { one, pool, run, tx, type Queryable, type Seller } from './db.ts';
import { HttpError } from './http.ts';
import { T } from './lang.ts';
import { getMine, myStoreId } from './products.ts';
import { publish, touch } from './sync.ts';

export interface Promotion { productId: string | null; productName: string | null; until: Date; nextAt: Date }

/** The store's last promotion, or null when it never had one. In hours, because a day can have 23 or 25 of them. */
export const lastPromotion = async (owner: Seller, db: Queryable = pool(owner.app)) => (await one<Promotion>(db, `SELECT r.product_id AS "productId", p.name AS "productName",
  r.starts_at + interval '24 hours' AS until, r.starts_at + interval '168 hours' AS "nextAt"
  FROM promotions r JOIN stores s ON s.id = r.store_id LEFT JOIN products p ON p.id = r.product_id WHERE s.owner_id = $1 ORDER BY r.starts_at DESC LIMIT 1`, [owner.id])) ?? null;

export async function promote(owner: Seller, id: string) {
  const storeId = await myStoreId(owner);
  const promotion = await tx(owner.app, async c => {
    await c.query('SELECT 1 FROM stores WHERE id = $1 FOR UPDATE', [storeId]); // two requests at once must not both count as the first
    const product = await getMine(owner, id, c), last = await lastPromotion(owner, c);
    if (!product.isAvailable) throw new HttpError(409, T('المنتج غير متوفر حالياً، فلا يمكن ترويجه', 'Ürün şu anda mevcut değil, öne çıkarılamaz'));
    if (last && last.nextAt.getTime() > Date.now()) throw new HttpError(409, T('يمكنك ترويج منتج واحد كل 7 أيام', 'Her 7 günde bir ürün öne çıkarabilirsin'));
    await run(c, 'INSERT INTO promotions (store_id, product_id) VALUES ($1, $2)', [storeId, product.id]);
    await touch(c, storeId, [product.id]);
    return lastPromotion(owner, c);
  });
  await publish(owner.app, storeId);
  return promotion;
}
