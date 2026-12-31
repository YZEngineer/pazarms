import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import pg from 'pg';
import { guest, ownerWithStore } from './client.ts';

const simple = new pg.Pool({ connectionString: process.env.SIMPLE_DATABASE_URL }), catalog = new pg.Pool({ connectionString: process.env.CATALOG_DATABASE_URL });
after(() => Promise.all([simple.end(), catalog.end()]));
const HOUR = 3_600_000, promoted = (slug: string) => guest().names(`/api/public/products?promoted=true&store=${slug}`);
const promote = (id: string) => `/api/owner/products/${id}/promote`;
/** As if the promotion had started this many hours earlier. */
async function earlier(id: string, hours: number) {
  await simple.query(`UPDATE promotions SET starts_at = starts_at - $2 * interval '1 hour' WHERE product_id = $1`, [id, hours]);
  await catalog.query(`UPDATE products SET promoted_until = promoted_until - $2 * interval '1 hour' WHERE source_product_id = $1`, [id, hours]);
}

test('a promoted product is shown as promoted for 24 hours', async () => {
  const { c, slug } = await ownerWithStore(), id = await c.addProduct('star', 5);
  await c.addProduct('plain', 5);
  assert.deepEqual(await promoted(slug), []);
  const p = await c.ok('POST', promote(id));
  assert.equal(p.productId, id);
  assert.ok(Math.abs(Date.parse(p.until) - Date.now() - 24 * HOUR) < 60_000, p.until);
  assert.ok(Math.abs(Date.parse(p.nextAt) - Date.now() - 7 * 24 * HOUR) < 60_000, p.nextAt);
  assert.deepEqual(await promoted(slug), ['star']);
  const all = (await guest().get(`/api/public/products?store=${slug}`)).items;
  assert.deepEqual(all.map((x: { name: string; isPromoted: boolean }) => [x.name, x.isPromoted]), [['plain', false], ['star', true]]); // the order of results is not for sale
  await earlier(id, 25);
  assert.deepEqual(await promoted(slug), []);
});

test('a store promotes once in seven days', async () => {
  const { c, slug } = await ownerWithStore(), first = await c.addProduct('first'), second = await c.addProduct('second');
  assert.equal(await c.get('/api/owner/promotion'), null);
  await c.ok('POST', promote(first));
  assert.equal(await c.status('POST', promote(second)), 409);
  await earlier(first, 6 * 24);
  assert.equal(await c.status('POST', promote(second)), 409);
  await earlier(first, 25);
  await c.ok('POST', promote(second));
  assert.deepEqual(await promoted(slug), ['second']);
  assert.equal((await c.get('/api/owner/promotion')).productId, second);
});

test('asking many times at once promotes one product', async () => {
  const { c, slug } = await ownerWithStore(), ids = await Promise.all(['a', 'b', 'c', 'd'].map(n => c.addProduct(n)));
  assert.deepEqual((await Promise.all(ids.map(id => c.status('POST', promote(id))))).sort(), [200, 409, 409, 409]);
  assert.equal((await promoted(slug)).length, 1);
});

test('deleting the promoted product does not give another promotion', async () => {
  const { c } = await ownerWithStore(), id = await c.addProduct('gone'), other = await c.addProduct('other');
  await c.ok('POST', promote(id));
  await c.ok('DELETE', `/api/owner/products/${id}`);
  assert.equal(await c.status('POST', promote(other)), 409);
  assert.equal((await c.get('/api/owner/promotion')).productId, null);
});

test('an edit keeps the promotion, and an unavailable product is not promoted', async () => {
  const { c, slug } = await ownerWithStore(), id = await c.addProduct('edited', 5), off = await c.addProduct('off', 5, false);
  assert.equal(await c.status('POST', promote(off)), 409);
  await c.ok('POST', promote(id));
  await c.ok('PUT', `/api/owner/products/${id}`, { name: 'edited twice', price: 6, isAvailable: true, categoryIds: [] });
  assert.deepEqual(await promoted(slug), ['edited twice']);
  await c.ok('PATCH', `/api/owner/products/${id}/availability`, { isAvailable: false });
  assert.deepEqual(await promoted(slug), []);
});

test('only the owner promotes their products', async () => {
  const { c } = await ownerWithStore(), { c: other } = await ownerWithStore(), id = await c.addProduct('mine');
  assert.equal(await other.status('POST', promote(id)), 404);
  assert.equal(await guest().status('POST', promote(id)), 401);
  assert.equal(await c.get('/api/owner/promotion'), null);
});
