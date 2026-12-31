// Pazar: the store app that counts stock. Its own database, accounts and cookie; Bulut only learns whether a product is available.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import pg from 'pg';
import { admin, category, type Client, file, guest, owner, ownerWithStore, PASSWORD, PNG, setStatus, sheet, unique } from './client.ts';

const catalog = new pg.Pool({ connectionString: process.env.CATALOG_DATABASE_URL }), pazar = new pg.Pool({ connectionString: process.env.PAZAR_DATABASE_URL });
after(() => Promise.all([catalog.end(), pazar.end()]));
const P = '/api/pazar/products';

async function seller(email = `${randomUUID()}@test.local`) { const c = guest(); await c.ok('POST', '/api/pazar/register', { fullName: 'Stock', email, password: PASSWORD }); return c; }
async function stock(show = true) {
  const c = await seller(), { slug } = await c.ok('PUT', '/api/pazar/store', { name: 'Pazar ' + unique(), city: 'Bursa' });
  if (show) await setStatus(slug, 'Active');
  return { c, slug: slug as string };
}
const add = async (c: Client, name: string, quantity?: number, more = {}): Promise<string> => (await c.ok('POST', P, { name, price: 5, quantity, ...more })).id;
const shown = async (slug: string) => Object.fromEntries((await guest().get(`/api/public/products?store=${slug}`)).items.map((x: { name: string; isAvailable: boolean }) => [x.name, x.isAvailable]));
const row = async (slug: string) => (await (await admin()).get('/api/admin/stores?size=60')).items.find((x: { slug: string }) => x.slug === slug);

test('a product with stock is available on Bulut, and one without is not', async () => {
  const { c, slug } = await stock(), id = await add(c, 'full', 2);
  await add(c, 'empty', 0); await add(c, 'not counted');
  assert.deepEqual(await shown(slug), { full: true, empty: false, 'not counted': false });
  assert.equal((await c.ok('PATCH', `${P}/${id}/quantity`, { change: -2 })).quantity, 0);
  assert.equal((await shown(slug)).full, false);
  await c.ok('PATCH', `${P}/${id}/quantity`, { change: 7 });
  assert.equal((await shown(slug)).full, true);
});

test('availability follows the stock, whatever the request says', async () => {
  const { c, slug } = await stock();
  await add(c, 'claimed', 0, { isAvailable: true }); await add(c, 'denied', 3, { isAvailable: false });
  assert.deepEqual(await shown(slug), { claimed: false, denied: true });
});

test('visitors and other programs never see how many there are, nor the barcode', async () => {
  const { c, slug } = await stock(), code = '86' + Date.now();
  await add(c, 'secret', 4321, { barcode: code });
  const id = (await guest().get(`/api/public/products?store=${slug}`)).items[0].id;
  const seen = JSON.stringify([await guest().get(`/api/public/products?store=${slug}`), await guest().get(`/api/public/products/${id}`), (await catalog.query('SELECT to_jsonb(p) FROM products p WHERE id = $1', [id])).rows]);
  assert.ok(seen.includes('secret') && !seen.includes('4321') && !seen.includes(code) && !/quantity|barcode/i.test(seen));
});

test('stock never goes below zero, even with many sales at once', async () => {
  const { c } = await stock(), id = await add(c, 'last ones', 5);
  const answers = await Promise.all(Array.from({ length: 8 }, () => c.status('PATCH', `${P}/${id}/quantity`, { change: -1 })));
  assert.deepEqual(answers.sort(), [200, 200, 200, 200, 200, 409, 409, 409]);
  assert.equal((await c.get(`${P}/${id}`)).quantity, 0);
  for (const change of [0, 1.5, '1', null, 1e9]) assert.equal(await c.status('PATCH', `${P}/${id}/quantity`, { change }), 400, String(change));
  for (const quantity of [-1, 1.5, '3', 1e9]) assert.equal(await c.status('POST', P, { name: 'x', quantity }), 400, String(quantity));
});

test('a barcode finds its product and belongs to one product per store', async () => {
  const { c } = await stock(), { c: other } = await stock();
  await add(c, 'tea', 1, { barcode: '8690001' }); await add(c, 'coffee', 1, { barcode: '8690002' });
  assert.deepEqual(await c.names(`${P}?q=8690002`), ['coffee']);
  assert.deepEqual(await c.names(`${P}?q=te`), ['tea']);
  assert.equal(await c.status('POST', P, { name: 'copy', barcode: '8690001' }), 400);
  await add(other, 'their tea', 1, { barcode: '8690001' });
  await add(c, 'no code 1'); await add(c, 'no code 2');
});

test('an edit without a quantity or barcode keeps them', async () => {
  const { c } = await stock(), id = await add(c, 'kept', 9, { barcode: '77' });
  await c.ok('PUT', `${P}/${id}`, { name: 'renamed', price: 6 });
  const p = await c.get(`${P}/${id}`);
  assert.deepEqual([p.name, p.quantity, p.barcode, p.isAvailable], ['renamed', 9, '77', true]);
  await c.ok('PUT', `${P}/${id}`, { name: 'renamed', quantity: 0, barcode: null });
  const q = await c.get(`${P}/${id}`);
  assert.deepEqual([q.quantity, q.barcode, q.isAvailable], [0, null, false]);
});

test('Pazar works before its store is shown on Bulut, and the admin turns that on and off', async () => {
  const { c, slug } = await stock(false);
  await add(c, 'inside', 3);
  assert.deepEqual([await c.names(P), await shown(slug)], [['inside'], {}]);
  const x = await row(slug);
  assert.deepEqual([x.source, x.ownerName, x.productCount], ['pazar', 'Stock', 1]);
  await setStatus(slug, 'Active');
  assert.deepEqual(await shown(slug), { inside: true });
  await setStatus(slug, 'Inactive');
  assert.deepEqual([await c.names(P), await shown(slug)], [['inside'], {}]);
});

test('Pazar and Bulut sellers have separate accounts and products', async () => {
  const email = `${randomUUID()}@test.local`, b = await owner(email), p = await seller(email), { c: other } = await stock(), { c: bulut } = await ownerWithStore();
  assert.equal(await b.status('GET', '/api/pazar/me'), 401);
  assert.equal(await p.status('GET', '/api/owner/me'), 401);
  const theirs = await add(other, 'theirs', 1), simple = await bulut.addProduct('simple one');
  const { c } = await stock();
  for (const id of [theirs, simple]) assert.deepEqual([await c.status('GET', `${P}/${id}`), await c.status('PATCH', `${P}/${id}/quantity`, { change: 1 }), await c.status('DELETE', `${P}/${id}`)], [404, 404, 404]);
  c.cookies.set('bulut.owner', c.cookies.get('bulut.pazar')!);
  assert.equal(await c.status('GET', '/api/owner/me'), 401);
  await c.ok('POST', '/api/pazar/logout');
  assert.equal(await c.status('GET', '/api/pazar/me'), 401);
  assert.equal((await b.get('/api/owner/me')).email, email);
});

test('the admin edits a Pazar product, sends a password link and deletes the store', async () => {
  const { c, slug } = await stock(), a = await admin(), id = await add(c, 'by admin', 4, { barcode: '55' }), { email } = await c.get('/api/pazar/me');
  await c.ok('POST', `${P}/${id}/images`, file(PNG, 'a.png'));
  await a.ok('PUT', `/api/admin/products/${id}`, { name: 'fixed by admin', price: 8, isAvailable: false });
  const p = await c.get(`${P}/${id}`);
  assert.deepEqual([p.name, p.price, p.quantity, p.barcode, p.isAvailable], ['fixed by admin', 8, 4, '55', true]);
  assert.ok((await a.get('/api/admin/products?q=fixed')).items.some((x: { sellerProductId: string }) => x.sellerProductId === id));
  assert.ok((await a.get('/api/admin/stores?q=' + email)).items.some((x: { slug: string }) => x.slug === slug));
  const { id: store } = await row(slug), { path } = await a.ok('POST', `/api/admin/stores/${store}/password-link`, {}), [page, token] = path.split('#');
  assert.equal(page, '/pazar/reset');
  assert.equal(await guest().status('POST', '/api/owner/reset', { token, password: 'new-password-1' }), 400);
  await guest().ok('POST', '/api/pazar/reset', { token, password: 'new-password-1' });
  await guest().ok('POST', '/api/pazar/login', { email, password: 'new-password-1' });
  await a.ok('DELETE', `/api/admin/stores/${store}`);
  assert.equal((await pazar.query('SELECT 1 FROM products WHERE id = $1', [id])).rowCount, 0);
  assert.equal(await guest().status('GET', `/api/public/stores/${slug}`), 404);
});

test('a stock file fills barcodes and quantities, and importing again updates by barcode', async () => {
  await category('Grup ' + unique());
  const { c, slug } = await stock(), send = async (...rows: unknown[][]) => c.ok('POST', P + '/import', file(await sheet(['Barkod', 'Ürün Adı', 'Satış Fiyatı', 'Stok'], ...rows), 'p.xlsx'));
  const first = await send([8690001, 'Çay', 12.5, 10], [8690002, 'Şeker', 40, 0], ['', 'Ekmek', 15, 3], [8690004, 'Kola', 30, 'çok'], [8690005, 'Kola', 55, 2]);
  assert.deepEqual([first.added, first.updated, first.warnings.length], [5, 0, 1]); // the same name with another barcode is another product
  assert.deepEqual(await shown(slug), { 'Çay': true, 'Şeker': false, Ekmek: true, Kola: true });
  const again = await send([8690001, 'Çay 500 g', 14, ''], ['', 'Ekmek', '', 0], [8690002, 'Şeker', '', 6]);
  assert.deepEqual([again.added, again.updated], [0, 3]);
  const by = Object.fromEntries((await c.get(P + '?size=60')).items.map((x: { barcode: string; name: string; price: number; quantity: number }) => [x.barcode ?? x.name, [x.price, x.quantity]]));
  assert.deepEqual(by, { 8690001: [14, 10], 8690002: [40, 6], Ekmek: [15, 0], 8690004: [30, 0], 8690005: [55, 2] });
});

test('no other program can write as Pazar', async () => assert.equal(await (await admin()).status('POST', '/api/admin/keys', { name: 'x', source: 'pazar' }), 400));
