import { type User, type ApiKey, type SellerArea, appOf, keyFrom, userFrom } from './auth.ts';
import type { Seller } from './db.ts';
import { T, withLang } from './lang.ts';
import { clean } from './text.ts';

export type FieldErrors = Record<string, string[]>;

/** Thrown anywhere in a route; becomes { status, detail, errors }. */
export class HttpError extends Error {
  status: number; errors?: FieldErrors; retryAfter?: number;
  constructor(status: number, detail?: string, errors?: FieldErrors) { super(detail ?? ''); this.status = status; this.errors = errors; }
}
export const notFound = () => new HttpError(404);
export const noContent = () => new Response(null, { status: 204 });

const problem = (e: HttpError) => Response.json({ status: e.status, ...(e.message && { detail: e.message }), ...(e.errors && { errors: e.errors }) },
  { status: e.status, headers: e.retryAfter ? { 'Retry-After': String(e.retryAfter) } : undefined });

export interface Ctx<P> { req: Request; url: URL; query: URLSearchParams; params: P }
type NextContext<P> = { params: Promise<P> };
type Handler<P, X> = (c: Ctx<P> & X) => Promise<Response | object | null>;

function wrap<P, X>(guard: (req: Request) => Promise<X>, csrf: boolean, work: Handler<P, X>) {
  return async (req: Request, context: NextContext<P>): Promise<Response> => {
    const url = new URL(req.url);
    const lang = (req.headers.get('x-lang') ?? url.searchParams.get('lang')) === 'tr' ? 'tr' : 'ar';
    return withLang(lang, async () => {
      try {
        // Browsers can't add this header from another site without CORS, which this API never allows.
        if (csrf && !['GET', 'HEAD'].includes(req.method) && !req.headers.has('x-requested-with')) throw new HttpError(400, 'Missing X-Requested-With header');
        const who = await guard(req);
        const result = await work({ req, url, query: url.searchParams, params: await context.params, ...who });
        return result instanceof Response ? result : Response.json(result);
      } catch (e) {
        if (e instanceof HttpError) return problem(e);
        console.error(`${req.method} ${url.pathname} failed:`, e);
        return problem(new HttpError(500));
      }
    });
  };
}

const session = (area: SellerArea | 'admin') => async (req: Request) => {
  const user = await userFrom(req, area);
  if (!user) throw new HttpError(401);
  return { user };
};
const key = (write: boolean) => async (req: Request) => {
  const apiKey = await keyFrom(req);
  if (!apiKey) throw new HttpError(401, 'Send a valid key: Authorization: Bearer <key>');
  if (write && !apiKey.source) throw new HttpError(403, 'This key can only read');
  return { key: apiKey };
};

/** No login: public reads, and the login routes themselves. */
export const open = <P = object>(work: Handler<P, object>) => wrap<P, object>(async () => ({}), true, work);
/** The routes under /api/pazar are the same as under /api/owner, for Pazar's own accounts and database. */
export const sellerArea = (req: Request): SellerArea => (new URL(req.url).pathname.startsWith('/api/pazar/') ? 'pazar' : 'owner');
const seller = async (req: Request) => { const area = sellerArea(req), { user } = await session(area)(req); return { user: { ...user, app: appOf(area) } }; };
export const owner = <P = object>(work: Handler<P, { user: User & Seller }>) => wrap(seller, true, work);
export const admin = <P = object>(work: Handler<P, { user: User }>) => wrap(session('admin'), true, work);
/** For other programs. They send a key instead of a cookie, so there is no cross-site risk to guard against. */
export const reader = <P = object>(work: Handler<P, { key: ApiKey }>) => wrap(key(false), false, work);
export const writer = <P = object>(work: Handler<P, { key: ApiKey & { source: string } }>) => wrap(key(true) as (r: Request) => Promise<{ key: ApiKey & { source: string } }>, false, work);

// ---- input ----

async function readBody(req: Request, max: number): Promise<Uint8Array<ArrayBuffer>> {
  const tooBig = () => new HttpError(413, T('الملف أكبر من الحد المسموح', 'Dosya izin verilen boyuttan büyük'));
  if (Number(req.headers.get('content-length')) > max) throw tooBig();
  const parts: Uint8Array[] = [];
  let size = 0;
  if (req.body) for await (const part of req.body as unknown as AsyncIterable<Uint8Array>) {
    size += part.length;
    if (size > max) throw tooBig();
    parts.push(part);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}

export async function json(req: Request, max = 100_000): Promise<Record<string, unknown>> {
  const body = await readBody(req, max);
  let value: unknown;
  try { value = JSON.parse(new TextDecoder().decode(body)); } catch { throw new HttpError(400, 'The body must be JSON'); }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new HttpError(400, 'The body must be a JSON object');
  return value as Record<string, unknown>;
}

export const MAX_FILE = 5 * 1024 * 1024;
export async function upload(req: Request): Promise<{ form: FormData; bytes: Buffer }> {
  const body = await readBody(req, MAX_FILE + 100_000);
  let form: FormData;
  try { form = await new Response(body, { headers: { 'content-type': req.headers.get('content-type') ?? '' } }).formData(); }
  catch { throw new HttpError(400, 'Send the file as multipart/form-data'); }
  const file = form.get('file');
  if (!(file instanceof Blob)) throw new HttpError(400, 'Send the file in the field "file"');
  return { form, bytes: Buffer.from(await file.arrayBuffer()) };
}

export const MAX_QUANTITY = 1_000_000;
/** Reads fields from a JSON body and collects every problem before refusing. */
export class Fields {
  readonly errors: FieldErrors = {};
  private readonly body: Record<string, unknown>;
  private readonly prefix: string;
  constructor(body: Record<string, unknown>, prefix = '') { this.body = body; this.prefix = prefix; }
  fail(field: string, message: string) { this.errors[this.prefix + field] ??= [message]; }
  check() { if (Object.keys(this.errors).length) throw new HttpError(400, undefined, this.errors); }
  text(field: string, max: number): string | null {
    const v = this.body[field];
    if (v === undefined || v === null) return null;
    if (typeof v !== 'string') { this.fail(field, T('القيمة غير صحيحة', 'Değer geçersiz')); return null; }
    const s = clean(v);
    if (s && s.length > max) this.fail(field, T(`الحد الأقصى ${max} حرفاً`, `En fazla ${max} karakter`));
    return s;
  }
  required(field: string, max: number): string {
    const s = this.text(field, max);
    if (!s) this.fail(field, T('هذا الحقل مطلوب', 'Bu alan zorunlu'));
    return s ?? '';
  }
  number(field: string, min: number, max: number, message: string, errorField = field): number | null {
    const v = this.body[field];
    if (v === undefined || v === null) return null;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) { this.fail(errorField, message); return null; }
    return v;
  }
  bool(field: string, fallback: boolean): boolean {
    const v = this.body[field];
    if (v === undefined || v === null) return fallback;
    if (typeof v !== 'boolean') this.fail(field, T('القيمة غير صحيحة', 'Değer geçersiz'));
    return v === true;
  }
  list(field: string, max: number): unknown[] {
    const v = this.body[field];
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v) || v.length > max) { this.fail(field, T('القيمة غير صحيحة', 'Değer geçersiz')); return []; }
    return v;
  }
  ids(field: string): number[] {
    const v = this.list(field, 50);
    if (!v.every(x => Number.isInteger(x) && (x as number) > 0 && (x as number) < 2 ** 31)) { this.fail(field, T('القيمة غير صحيحة', 'Değer geçersiz')); return []; }
    return [...new Set(v as number[])];
  }
  quantity() { // whole pieces only
    const message = T('الكمية رقم صحيح، صفر أو أكثر', 'Miktar sıfır veya daha büyük bir tam sayı olmalı'), n = this.number('quantity', 0, MAX_QUANTITY, message);
    if (n !== null && !Number.isInteger(n)) this.fail('quantity', message);
    return n;
  }
  price() {
    const p = this.number('price', 0, 999_999_999, T('السعر غير صحيح', 'Fiyat geçersiz'));
    return p === null ? null : Math.round(p * 100) / 100;
  }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function uuid(s: string): string { if (!UUID.test(s)) throw notFound(); return s; }
export function intId(s: string): number { const n = Number(s); if (!/^\d+$/.test(s) || n > 2 ** 31 - 1) throw notFound(); return n; }

const queryNumber = (q: URLSearchParams, name: string) => { const v = q.get(name)?.trim(); return v ? Number(v) : null; };
export function paging(q: URLSearchParams, fallback = 24, most = 60) {
  const clamp = (n: number | null, d: number, max: number) => (n === null || !Number.isFinite(n) ? d : Math.min(Math.max(Math.trunc(n), 1), max));
  const page = clamp(queryNumber(q, 'page'), 1, 10_000), size = clamp(queryNumber(q, 'size'), fallback, most);
  return { page, size, offset: (page - 1) * size };
}
/** A price limit from the address; anything that is not a number is ignored. */
export const limit = (q: URLSearchParams, name: string) => { const n = queryNumber(q, name); return n !== null && Number.isFinite(n) && Math.abs(n) < 1e9 ? n : null; };

export interface Near { lat: number; lng: number; km: number | null }
/** Where the visitor is: latitude and longitude together, or none. Only a distance (km) leaves shops out. */
export function near(q: URLSearchParams): Near | null {
  const lat = queryNumber(q, 'lat'), lng = queryNumber(q, 'lng'), km = queryNumber(q, 'km');
  if (lat === null && lng === null) return null;
  if (lat === null || lng === null || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180) || (km !== null && !(km > 0 && km <= 500)))
    throw new HttpError(400, undefined, { location: [T('الموقع غير صحيح', 'Konum geçersiz')] });
  return { lat, lng, km };
}
