import { one, run, tx } from '@/lib/db.ts';
import { owner, upload } from '@/lib/http.ts';
import { deleteImages, saveImage } from '@/lib/images.ts';
import { myStore, myStoreId } from '@/lib/products.ts';
import { publish, touch } from '@/lib/sync.ts';

export const POST = owner(async ({ req, user }) => {
  const id = await myStoreId(user), { bytes } = await upload(req), name = await saveImage(bytes);
  const old = await tx(user.app, async c => {
    const s = await one<{ logo: string | null }>(c, 'SELECT logo_path AS logo FROM stores WHERE id = $1 FOR UPDATE', [id]);
    await run(c, 'UPDATE stores SET logo_path = $2 WHERE id = $1', [id, name]);
    await touch(c, id, [null]);
    return s?.logo;
  });
  await publish(user.app, id);
  if (old) await deleteImages([old]);
  return myStore(user);
});
