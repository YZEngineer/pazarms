import { randomUUID } from 'node:crypto';
import { isUnique, one, run, tx } from '@/lib/db.ts';
import { Fields, HttpError, json, noContent, owner } from '@/lib/http.ts';
import { T } from '@/lib/lang.ts';
import { myStore } from '@/lib/products.ts';
import { storeFields } from '@/lib/store-fields.ts';
import { publish, touch } from '@/lib/sync.ts';

export const GET = owner(async ({ user }) => (await myStore(user)) ?? noContent());

export const PUT = owner(async ({ req, user }) => {
  const f = new Fields(await json(req)), s = storeFields(f);
  f.check();
  const values = [user.id, s.name, s.description, s.phone, s.city, s.address, s.latitude, s.longitude];
  let id: string;
  try {
    id = await tx(user.app, async c => {
      let store = await one<{ id: string }>(c, 'UPDATE stores SET name = $2, description = $3, phone = $4, city = $5, address = $6, latitude = $7, longitude = $8 WHERE owner_id = $1 RETURNING id', values);
      if (!store) {
        store = { id: randomUUID() };
        await run(c, 'INSERT INTO stores (owner_id, name, description, phone, city, address, latitude, longitude, id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [...values, store.id]);
      }
      await touch(c, store.id, [null]);
      return store.id;
    });
  } catch (e) { // the same form sent twice at once
    if (isUnique(e)) throw new HttpError(409, T('تعذّر الحفظ، حاول مرة ثانية', 'Kaydedilemedi, tekrar dene'));
    throw e;
  }
  await publish(user.app, id);
  return myStore(user);
});
