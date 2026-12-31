import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';

export const PASSWORD = 'test-password-123';
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const BASE = process.env.TEST_URL!;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** A browser: keeps cookies and sends the custom header. */
export class Client {
  cookies = new Map<string, string>();
  headers: Record<string, string> = { 'X-Requested-With': 'tests' };
  async send(method: string, url: string, body?: unknown): Promise<Response> {
    const form = body instanceof FormData;
    const r = await fetch(BASE + url, { method, redirect: 'manual', body: form ? body : body === undefined ? undefined : JSON.stringify(body),
      headers: { ...this.headers, ...(!form && body !== undefined && { 'Content-Type': 'application/json' }), ...(this.cookies.size && { Cookie: [...this.cookies].map(c => c.join('=')).join('; ') }) } });
    for (const c of r.headers.getSetCookie()) { const [, k, v] = c.match(/^([^=]+)=([^;]*)/)!; this.cookies.set(k, v); }
    return r;
  }
  async status(method: string, url: string, body?: unknown) { const r = await this.send(method, url, body); await r.arrayBuffer(); return r.status; }
  /** Sends and expects success. */
  async ok(method: string, url: string, body?: unknown): Promise<Any> {
    const r = await this.send(method, url, body), text = await r.text();
    assert.ok(r.ok, `${method} ${url}: ${r.status} ${text}`);
    return text ? JSON.parse(text) : null;
  }
  get = (url: string) => this.ok('GET', url);
  names = async (url: string): Promise<string[]> => (await this.get(url)).items.map((x: Any) => x.name);
  addProduct = async (name: string, price: number | null = null, isAvailable = true, ...categoryIds: number[]): Promise<string> =>
    (await this.ok('POST', '/api/owner/products', { name, price, isAvailable, categoryIds })).id;
  product = async (name: string): Promise<Any> => (await this.get('/api/owner/products?size=60')).items.find((x: Any) => x.name === name);
}

export const unique = () => randomUUID().slice(0, 8);
export const guest = () => new Client();
export async function admin() { const c = guest(); await c.ok('POST', '/api/admin/login', { email: 'admin@test.local', password: PASSWORD }); return c; }
export async function owner(email = `${randomUUID()}@test.local`) { const c = guest(); await c.ok('POST', '/api/owner/register', { fullName: 'Owner', email, password: PASSWORD }); return c; }

export async function setStatus(slug: string, status: string) {
  const a = await admin();
  for (let page = 1; ; page++) {
    const { items } = await a.get(`/api/admin/stores?size=60&page=${page}`), s = items.find((x: Any) => x.slug === slug);
    if (s) return a.ok('PUT', `/api/admin/stores/${s.id}/status`, { status });
    assert.ok(items.length, `no store ${slug}`);
  }
}
export async function ownerWithStore(store: Record<string, unknown> = {}, approve = true) {
  const c = await owner(), { slug } = await c.ok('PUT', '/api/owner/store', { name: 'Store ' + unique(), city: 'Bursa', ...store });
  if (approve) await setStatus(slug, 'Active');
  return { c, slug: slug as string };
}
export const category = async (name: string, nameTr?: string): Promise<number> => (await (await admin()).ok('POST', '/api/admin/categories', { name, nameTr })).id;
export function file(bytes: Uint8Array | Buffer, name: string, fields: Record<string, string | number> = {}) {
  const f = new FormData();
  f.append('file', new Blob([new Uint8Array(bytes)]), name);
  for (const [k, v] of Object.entries(fields)) f.append(k, String(v));
  return f;
}
export async function sheet(...rows: unknown[][]) {
  const b = new ExcelJS.Workbook();
  b.addWorksheet('x').addRows(rows);
  return Buffer.from(await b.xlsx.writeBuffer());
}
