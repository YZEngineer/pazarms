import { newKey } from '@/lib/auth.ts';
import { isApp, many, one, pool } from '@/lib/db.ts';
import { admin, Fields, json } from '@/lib/http.ts';
import { T } from '@/lib/lang.ts';

const COLUMNS = 'id, name, source, prefix, created_at AS "createdAt", last_used_at AS "lastUsedAt", revoked_at AS "revokedAt"';
export const GET = admin(() => many(pool('catalog'), `SELECT ${COLUMNS} FROM api_keys ORDER BY revoked_at IS NOT NULL, created_at DESC`));

/** The key itself is in this answer only; afterwards just its hash is kept. */
export const POST = admin(async ({ req }) => {
  const f = new Fields(await json(req)), name = f.required('name', 80), source = f.text('source', 40);
  if (source && (!/^[a-z][a-z0-9-]*$/.test(source) || isApp(source))) f.fail('source', T('اسم التطبيق: أحرف إنجليزية صغيرة وأرقام فقط، ولا يكون simple أو pazar', 'Uygulama adı: yalnızca küçük İngilizce harfler ve rakamlar; simple veya pazar olamaz'));
  f.check();
  const key = newKey();
  const row = await one(pool('catalog'), `INSERT INTO api_keys (name, source, prefix, key_hash) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`, [name, source, key.prefix, key.hash]);
  return Response.json({ ...row, key: key.value }, { status: 201 });
});
