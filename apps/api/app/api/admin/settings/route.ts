import { one, pool, run } from '@/lib/db.ts';
import { admin, Fields, json } from '@/lib/http.ts';

const read = () => one(pool('catalog'), 'SELECT auto_approve AS "autoApprove" FROM settings');
export const GET = admin(async () => (await read())!);
/** Only new stores follow it. Those already waiting, or stopped, stay as they are. */
export const PUT = admin(async ({ req }) => {
  const f = new Fields(await json(req)), auto = f.bool('autoApprove', false);
  f.check();
  await run(pool('catalog'), 'UPDATE settings SET auto_approve = $1', [auto]);
  return (await read())!;
});
