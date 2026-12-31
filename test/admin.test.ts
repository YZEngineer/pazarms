import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { admin, category, file, guest, ownerWithStore, PASSWORD, PNG, unique } from './client.ts';

test('the admin adds, edits and deletes a seller’s products, and the seller sees the same', async () => {
  const a = await admin(), g = guest(), cat = await category('admin ' + unique()), { c, slug } = await ownerWithStore();
  const store = (await a.get('/api/admin/stores?size=60')).items.find((s: { slug: string }) => s.slug === slug).sellerStoreId;
  const { id } = await a.ok('POST', '/api/admin/products', { storeId: store, name: 'by admin', price: 5, categoryIds: [cat] }), u = `/api/admin/products/${id}`;
  assert.deepEqual(await c.names('/api/owner/products'), ['by admin']);
  await a.ok('PUT', u, { name: 'edited', price: 7, isAvailable: false, categoryIds: [cat] });
  const img = await a.ok('POST', u + '/images', file(PNG, 'a.png'));
  const [shown] = (await g.get(`/api/public/products?store=${slug}`)).items;
  assert.deepEqual([shown.name, shown.price, shown.isAvailable, shown.imageUrl], ['edited', 7, false, img.url]);
  await c.ok('PUT', `/api/owner/products/${id}`, { name: 'seller again', isAvailable: true }); // both work on the same product
  assert.equal((await a.get(u)).name, 'seller again');
  await a.ok('DELETE', `${u}/images/${img.id}`);
  assert.equal(await g.status('GET', img.url), 404);
  await a.ok('DELETE', u);
  assert.deepEqual([await c.names('/api/owner/products'), await g.names(`/api/public/products?store=${slug}`)], [[], []]);
  assert.equal(await a.status('GET', u), 404);
});

test('only an admin can use the admin’s product routes and settings', async () => {
  const { c } = await ownerWithStore(), id = await c.addProduct('mine'), u = `/api/admin/products/${id}`;
  for (const who of [c, guest()]) assert.deepEqual([await who.status('GET', u), await who.status('PUT', u, { name: 'x' }), await who.status('DELETE', u), await who.status('POST', u + '/images', file(PNG, 'a.png')),
    await who.status('DELETE', `${u}/images/${randomUUID()}`), await who.status('POST', '/api/admin/products', { name: 'x' }), await who.status('GET', '/api/admin/settings'), await who.status('PUT', '/api/admin/settings', { autoApprove: true })], Array(8).fill(401));
  assert.deepEqual(await c.names('/api/owner/products'), ['mine']);
});

test('odd product input from the admin gets a 4xx answer', async () => {
  const a = await admin();
  assert.deepEqual([await a.status('POST', '/api/admin/products', { name: 'x' }), await a.status('POST', '/api/admin/products', { name: 'x', storeId: randomUUID() }), await a.status('GET', '/api/admin/products/nope'),
    await a.status('DELETE', `/api/admin/products/${randomUUID()}`), await a.status('PUT', '/api/admin/settings', { autoApprove: 'yes' })], [404, 404, 404, 404, 400]);
});

test('the admin deletes a store with its products and pictures, and nothing else', async () => {
  const a = await admin(), g = guest(), { c, slug } = await ownerWithStore(), { c: other, slug: otherSlug } = await ownerWithStore();
  const id = await c.addProduct('goes', 3), img = await c.ok('POST', `/api/owner/products/${id}/images`, file(PNG, 'a.png'));
  await c.ok('POST', '/api/owner/store/logo', file(PNG, 'logo.png'));
  const { logoUrl } = await c.get('/api/owner/store'), [shown] = (await g.get(`/api/public/products?store=${slug}`)).items;
  await other.addProduct('stays');
  const u = `/api/admin/stores/${(await a.get('/api/admin/stores?size=60')).items.find((s: { slug: string }) => s.slug === slug).id}`;
  assert.deepEqual([await c.status('DELETE', u), await g.status('DELETE', u), await g.status('GET', logoUrl)], [401, 401, 200]);
  await a.ok('DELETE', u);
  assert.deepEqual([await g.status('GET', `/api/public/stores/${slug}`), await g.status('GET', `/api/public/products/${shown.id}`), await g.status('GET', img.url), await g.status('GET', logoUrl), await a.status('GET', `/api/admin/products/${id}`), await a.status('DELETE', u)], Array(6).fill(404));
  assert.deepEqual([await c.names('/api/owner/products'), await g.names(`/api/public/products?store=${otherSlug}`)], [[], ['stays']]);
  await c.ok('PUT', '/api/owner/store', { name: 'Again', city: 'Bursa' }); // the seller's account is still there
  assert.equal((await c.get('/api/owner/store')).status, 'Pending');
});

test('a seller who forgot the password gets a one-time link from the admin', async () => {
  const a = await admin(), g = guest(), { c, slug } = await ownerWithStore(), { email } = await c.get('/api/owner/me'), fresh = 'a-new-password-1';
  const u = `/api/admin/stores/${(await a.get('/api/admin/stores?q=' + email)).items.find((s: { slug: string }) => s.slug === slug).id}/password-link`;
  assert.deepEqual([await c.status('POST', u, {}), await g.status('POST', u, {}), await a.status('POST', `/api/admin/stores/${randomUUID()}/password-link`, {})], [401, 401, 404]);
  const token = async () => (await a.ok('POST', u, {})).path.split('#')[1] as string, reset = (t: unknown, password: string) => guest().status('POST', '/api/owner/reset', { token: t, password });
  const old = await token(), now = await token();
  assert.deepEqual([await reset(old, fresh), await reset('nope', fresh), await reset(null, fresh), await reset(now, 'short')], [400, 400, 400, 400]); // a new link stops the old one, and a refused password doesn't use it up
  assert.equal(await reset(now, fresh), 200);
  assert.equal(await reset(now, fresh), 400);
  assert.equal(await c.status('GET', '/api/owner/me'), 401); // everyone signed in with the old password is out
  assert.deepEqual([await guest().status('POST', '/api/owner/login', { email, password: PASSWORD }), await guest().status('POST', '/api/owner/login', { email, password: fresh })], [401, 200]);
});
