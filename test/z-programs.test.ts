// API keys, and the way changes reach the catalog.
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { after, test } from 'node:test';
import pg from 'pg';
import { admin, Client, guest, ownerWithStore, setStatus, unique } from './client.ts';

const catalog = new pg.Pool({ connectionString: process.env.CATALOG_DATABASE_URL }), simple = new pg.Pool({ connectionString: process.env.SIMPLE_DATABASE_URL });
after(() => Promise.all([catalog.end(), simple.end()]));

async function program(source?: string) {
  const a = await admin(), made = await a.ok('POST', '/api/admin/keys', { name: 'test', source }), c = new Client();
  c.headers = { Authorization: 'Bearer ' + made.key };
  return { c, id: made.id as string, key: made.key as string, a };
}

test('a key is shown once, stored hashed, and can be stopped', async () => {
  const { c, id, key, a } = await program();
  await c.get('/api/v1/stores');
  const list = await a.get('/api/admin/keys');
  assert.ok(!JSON.stringify(list).includes(key));
  assert.ok(list.find((k: { id: string }) => k.id === id).lastUsedAt);
  assert.ok(!JSON.stringify((await catalog.query('SELECT * FROM api_keys')).rows).includes(key));
  await a.ok('DELETE', `/api/admin/keys/${id}`);
  assert.equal(await c.status('GET', '/api/v1/stores'), 401);
});

test('a read key can read but not write, and sees no owner data', async () => {
  const { c } = await program(), { c: o, slug } = await ownerWithStore(), { email } = await o.get('/api/owner/me');
  await o.addProduct('for programs', 5);
  assert.equal(await c.status('PUT', '/api/v1/stores/1', { name: 'x', city: 'y' }), 403);
  assert.equal(await c.status('GET', '/api/owner/products'), 401);
  assert.equal(await c.status('GET', '/api/admin/stores'), 401);
  const text = JSON.stringify([await c.get('/api/v1/stores?size=200'), await c.get(`/api/v1/products?store=${slug}`)]);
  assert.ok(text.includes('for programs') && !text.includes(email) && !/password|hash/i.test(text));
});

test('another app sends its stores and products; repeats update, and approval stays with the admin', async () => {
  const app = 'erp-' + unique(), { c } = await program(app), g = guest(), u = '/api/v1/stores/S-1';
  assert.equal(await c.status('PUT', u + '/products/P1', { name: 'x' }), 404);
  const { slug, status } = await c.ok('PUT', u, { name: 'ERP ' + app, city: 'Ankara', status: 'Active' });
  assert.equal(status, 'Pending');
  await c.ok('PUT', u + '/products', { products: [{ id: 'P1', name: 'One', price: 3, quantity: 44 }, { id: 2, name: 'Two', imageUrls: ['https://example.com/a.png'] }] });
  await c.ok('PUT', u + '/products/P1', { name: 'One again' });
  await c.ok('PUT', u, { name: 'ERP ' + app, city: 'Izmit' });
  const list = await c.get(`/api/v1/products?source=${app}`);
  assert.deepEqual(list.items.map((p: { sourceProductId: string; name: string; price: number | null }) => [p.sourceProductId, p.name, p.price]).sort(), [['2', 'Two', null], ['P1', 'One again', null]]);
  assert.ok(!JSON.stringify(list).includes('quantity'));
  assert.equal((await g.get(`/api/public/products?store=${slug}`)).total, 0);
  await setStatus(slug, 'Active');
  assert.equal((await g.get(`/api/public/products?store=${slug}`)).total, 2);
  await c.ok('DELETE', u + '/products/P1');
  assert.deepEqual(await g.names(`/api/public/products?store=${slug}`), ['Two']);
  assert.equal(await c.status('DELETE', u + '/products/P1'), 404);
});

test('a writing key only touches its own app', async () => {
  const { c: a } = await program('app-' + unique()), { c: b } = await program('app-' + unique()), { slug } = await ownerWithStore();
  await a.ok('PUT', '/api/v1/stores/1', { name: 'A', city: 'x' });
  assert.equal(await b.status('DELETE', '/api/v1/stores/1'), 404);
  const { rows } = await catalog.query('SELECT source_store_id AS id FROM stores WHERE slug = $1', [slug]);
  assert.equal(await b.status('DELETE', `/api/v1/stores/${rows[0].id}`), 404);
  assert.equal(await (await admin()).status('POST', '/api/admin/keys', { name: 'x', source: 'simple' }), 400);
});

test('bad data from a program is refused as a whole', async () => {
  const app = 'bad-' + unique(), { c } = await program(app), u = '/api/v1/stores/1/products';
  await c.ok('PUT', '/api/v1/stores/1', { name: 'A', city: 'x' });
  for (const products of [[], [{ name: 'no id' }], [{ id: 'a', name: 'x' }, { id: 'a', name: 'y' }], [{ id: 'a', name: 'x' }, { id: 'b' }], [{ id: 'a', name: 'x', imageUrls: ['javascript:alert(1)'] }], [{ id: 'a', name: 'x', imageUrls: ['http://a.b/c.png'] }], [null]])
    assert.equal(await c.status('PUT', u, { products }), 400, JSON.stringify(products));
  assert.equal((await c.get('/api/v1/products?source=' + app)).total, 0);
  assert.equal(await c.status('GET', '/api/v1/stores?updatedSince=yesterday'), 400);
});

test('the documentation is valid JSON and lists every address', async () => {
  const doc = await guest().get('/api/v1/openapi.json');
  assert.deepEqual(Object.keys(doc.paths).sort(), ['/categories', '/products', '/stores', '/stores/{storeId}', '/stores/{storeId}/products', '/stores/{storeId}/products/{productId}']);
});

test('sending the same change twice does not duplicate a product', async () => {
  const { c, slug } = await ownerWithStore(), id = await c.addProduct('once');
  await simple.query('INSERT INTO outbox (store_id, product_id) SELECT store_id, id FROM products WHERE id = $1', [id]);
  for (let i = 0; i < 50 && (await simple.query('SELECT 1 FROM outbox WHERE product_id = $1', [id])).rowCount; i++) await wait(200);
  assert.deepEqual(await guest().names(`/api/public/products?store=${slug}`), ['once']);
});

test('when the catalog refuses a change, the seller still saves and it arrives later', async () => {
  const { c, slug } = await ownerWithStore(), kept = await c.addProduct('before'), names = async () => (await guest().names(`/api/public/products?store=${slug}`)).sort();
  // Only products with this name fail, so the other tests are not disturbed.
  await catalog.query(`ALTER TABLE products ADD CONSTRAINT blocked CHECK (name <> 'blocked for now')`);
  try {
    const id = await c.addProduct('blocked for now', 7);
    await c.ok('DELETE', `/api/owner/products/${kept}`);
    assert.equal((await c.get(`/api/owner/products/${id}`)).price, 7);
    assert.deepEqual(await names(), ['before']);
    assert.ok((await (await admin()).get('/api/admin/stats')).waitingChanges >= 2);
  } finally { await catalog.query('ALTER TABLE products DROP CONSTRAINT blocked'); }
  for (let i = 0; i < 100 && (await names())[0] !== 'blocked for now'; i++) await wait(200);
  assert.deepEqual(await names(), ['blocked for now']);
});

test('deleting a store sent by another program removes it from the catalog', async () => {
  const { c, a } = await program('erp-' + unique()), u = '/api/v1/stores/S-9', name = 'Gone ' + unique();
  await c.ok('PUT', u, { name, city: 'Bursa' });
  await c.ok('PUT', u + '/products', { products: [{ id: 'P1', name }] });
  const { id } = (await a.get('/api/admin/stores?q=' + encodeURIComponent(name))).items[0];
  await a.ok('DELETE', `/api/admin/stores/${id}`);
  assert.equal((await catalog.query('SELECT 1 FROM stores WHERE id = $1 UNION ALL SELECT 1 FROM products WHERE store_id = $1', [id])).rowCount, 0);
});
