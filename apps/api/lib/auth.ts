import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { type App, type DbName, type Seller, isUnique, one, pool, run, tx } from './db.ts';
import { Fields, HttpError, json } from './http.ts';
import { T } from './lang.ts';

export type SellerArea = 'owner' | 'pazar';
export type Area = SellerArea | 'admin';
export interface User { id: string; fullName: string; email: string }
export interface ApiKey { id: string; source: string | null }

// Sellers of each app and admins live in different databases and use different cookies, so one can never pass for the other.
const AREAS: Record<Area, { db: DbName; table: string; cookie: string }> = {
  owner: { db: 'simple', table: 'users', cookie: 'bulut.owner' },
  pazar: { db: 'pazar', table: 'users', cookie: 'bulut.pazar' },
  admin: { db: 'catalog', table: 'admins', cookie: 'bulut.admin' },
};
export const appOf = (area: SellerArea): App => (area === 'pazar' ? 'pazar' : 'simple');
const HOURS = 8;
const sha = (s: string) => createHash('sha256').update(s).digest();

// ---- passwords ----

const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const derive = (password: string, salt: Buffer) => new Promise<Buffer>((ok, bad) =>
  scrypt(password.normalize('NFKC'), salt, 32, COST, (e, k) => (e ? bad(e) : ok(k))));
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('base64')}$${(await derive(password, salt)).toString('base64')}`;
}
async function verify(password: string, stored: string) {
  const [, salt, hash] = stored.split('$');
  return timingSafeEqual(await derive(password, Buffer.from(salt, 'base64')), Buffer.from(hash, 'base64'));
}
const dummy = hashPassword(randomUUID());

// ---- login attempts ----

const attempts = new Map<string, { count: number; until: number }>();
/** Counts per address and per account: an address header can be forged, the account can't. */
function throttle(...keys: string[]) {
  const max = Number(process.env.AUTH_REQUESTS_PER_MINUTE ?? 10), now = Date.now();
  if (attempts.size > 10_000) for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
  for (const k of keys) {
    let a = attempts.get(k);
    if (!a || a.until < now) attempts.set(k, (a = { count: 0, until: now + 60_000 }));
    if (++a.count > max) { const e = new HttpError(429); e.retryAfter = Math.ceil((a.until - now) / 1000); throw e; }
  }
}
/** The last entry is the one added by the nearest proxy. */
const address = (req: Request) => req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'direct';

// ---- sessions ----

const cookie = (req: Request, area: Area, value: string, seconds: number) => {
  // Browsers drop Secure cookies on plain http, which is only used on this computer.
  const secure = (req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol).startsWith('https');
  return `${AREAS[area].cookie}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure ? '; Secure' : ''}`;
};
const token = (req: Request, area: Area) =>
  req.headers.get('cookie')?.split(/;\s*/).find(c => c.startsWith(AREAS[area].cookie + '='))?.slice(AREAS[area].cookie.length + 1);

async function signIn(req: Request, area: Area, user: User) {
  const value = randomBytes(32).toString('base64url'), db = pool(AREAS[area].db);
  await run(db, 'DELETE FROM sessions WHERE expires_at < now()');
  await run(db, `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '${HOURS} hours')`, [sha(value), user.id]);
  return Response.json({ fullName: user.fullName, email: user.email }, { headers: { 'Set-Cookie': cookie(req, area, value, HOURS * 3600) } });
}

export async function userFrom(req: Request, area: Area): Promise<User | undefined> {
  const value = token(req, area);
  if (!value) return;
  const { db, table } = AREAS[area];
  return one<User>(pool(db), `SELECT u.id, u.full_name AS "fullName", u.email FROM sessions s JOIN ${table} u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()`, [sha(value)]);
}

export async function login(req: Request, area: Area) {
  const body = await json(req);
  const email = String(body.email ?? '').replaceAll('\0', '').trim().toLowerCase().slice(0, 254), password = String(body.password ?? '').slice(0, 128);
  throttle(`ip:${address(req)}`, `${area}:${email}`);
  const { db, table } = AREAS[area];
  const user = await one<User & { hash: string }>(pool(db), `SELECT id, full_name AS "fullName", email, password_hash AS hash FROM ${table} WHERE email = $1`, [email]);
  // Always verify a hash, so timing does not reveal which emails exist.
  const ok = await verify(password, user?.hash ?? (await dummy));
  if (!user || !ok) throw new HttpError(401, T('البريد أو كلمة المرور غير صحيحة', 'E-posta veya şifre hatalı'));
  return signIn(req, area, user);
}

export async function logout(req: Request, area: Area) {
  const value = token(req, area);
  if (value) await run(pool(AREAS[area].db), 'DELETE FROM sessions WHERE token_hash = $1', [sha(value)]);
  return new Response(null, { status: 204, headers: { 'Set-Cookie': cookie(req, area, '', 0) } });
}

const checkPassword = (f: Fields, password: unknown) => { if (typeof password !== 'string' || password.length < 8 || password.length > 128) f.fail('password', T('كلمة المرور من 8 أحرف على الأقل', 'Şifre en az 8 karakter olmalı')); };
export async function register(req: Request, area: SellerArea) {
  throttle(`ip:${address(req)}`);
  const body = await json(req), f = new Fields(body);
  const fullName = f.required('fullName', 120), email = f.required('email', 254).toLowerCase(), password = body.password;
  if (email && !/^[^\s@<>"]+@[^\s@<>"]+$/.test(email)) f.fail('email', T('البريد الإلكتروني غير صحيح', 'E-posta geçersiz'));
  checkPassword(f, password);
  f.check();
  const user = { id: randomUUID(), fullName, email };
  try { await run(pool(appOf(area)), 'INSERT INTO users (id, email, full_name, password_hash) VALUES ($1, $2, $3, $4)', [user.id, email, fullName, await hashPassword(password as string)]); }
  catch (e) { if (!isUnique(e)) throw e; f.fail('email', T('هذا البريد مسجّل من قبل', 'Bu e-posta zaten kayıtlı')); f.check(); }
  return signIn(req, area, user);
}

// ---- forgotten passwords ----

/** For a seller who can't sign in: the admin sends them this address. It works once, for a day. The token is after the #, so no server log sees it. */
export async function passwordLink(seller: Seller) {
  const token = randomBytes(32).toString('base64url');
  await run(pool(seller.app), `INSERT INTO password_links (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '24 hours')
    ON CONFLICT (user_id) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at`, [seller.id, sha(token)]);
  return { path: `/${seller.app === 'pazar' ? 'pazar' : 'owner'}/reset#${token}` };
}
export async function resetPassword(req: Request, area: SellerArea) {
  throttle(`ip:${address(req)}`);
  const body = await json(req), f = new Fields(body);
  checkPassword(f, body.password);
  f.check();
  const hash = await hashPassword(body.password as string);
  const user = await tx(appOf(area), async c => {
    const link = await one<{ id: string }>(c, 'DELETE FROM password_links WHERE token_hash = $1 AND expires_at > now() RETURNING user_id AS id', [sha(String(body.token ?? ''))]);
    if (!link) throw new HttpError(400, T('الرابط غير صالح أو انتهت مدته. اطلب رابطاً جديداً من إدارة المنصة.', 'Bağlantı geçersiz veya süresi dolmuş. Platform yönetiminden yeni bir bağlantı iste.'));
    await run(c, 'DELETE FROM sessions WHERE user_id = $1', [link.id]);
    return (await one<User>(c, 'UPDATE users SET password_hash = $2 WHERE id = $1 RETURNING id, full_name AS "fullName", email', [link.id, hash]))!;
  });
  return signIn(req, area, user);
}

// ---- API keys ----

export function newKey() {
  const value = 'bulut_' + randomBytes(24).toString('base64url');
  return { value, prefix: value.slice(0, 12), hash: sha(value) };
}
export async function keyFrom(req: Request): Promise<ApiKey | undefined> {
  const value = req.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!value) return;
  const key = await one<ApiKey & { stale: boolean }>(pool('catalog'),
    `SELECT id, source, last_used_at IS NULL OR last_used_at < now() - interval '1 minute' AS stale FROM api_keys WHERE key_hash = $1 AND revoked_at IS NULL`, [sha(value)]);
  if (key?.stale) await run(pool('catalog'), 'UPDATE api_keys SET last_used_at = now() WHERE id = $1', [key.id]);
  return key;
}
