import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { admin, category, file, guest, owner, ownerWithStore, PASSWORD, PNG } from './client.ts';

test('an owner cannot read or change another store’s products', async () => {
  const { c: a } = await ownerWithStore(), { c: b } = await ownerWithStore();
  const id = await a.addProduct('mine', 10), img = (await a.ok('POST', `/api/owner/products/${id}/images`, file(PNG, 'x.png'))).id, u = `/api/owner/products/${id}`;
  const attempts = [
    await b.status('GET', u), await b.status('PUT', u, { name: 'stolen', isAvailable: false }), await b.status('PATCH', u + '/availability', { isAvailable: false }),
    await b.status('POST', u + '/images', file(PNG, 'x.png')), await b.status('DELETE', `${u}/images/${img}`), await b.status('DELETE', u)];
  assert.deepEqual(attempts, [404, 404, 404, 404, 404, 404]);
  assert.deepEqual(await b.names('/api/owner/products'), []);
  const mine = await a.get(u);
  assert.deepEqual([mine.name, mine.isAvailable, mine.images.length], ['mine', true, 1]);
});

test('a store id in the request is ignored', async () => {
  const { c: a, slug } = await ownerWithStore(), { c: b, slug: other } = await ownerWithStore();
  await a.ok('POST', '/api/owner/products', { name: 'p', isAvailable: true, storeId: randomUUID(), storeSlug: other });
  assert.deepEqual(await guest().names(`/api/public/products?store=${slug}`), ['p']);
  assert.deepEqual(await b.names('/api/owner/products'), []);
});

for (const url of ['/api/owner/store', '/api/owner/products', '/api/owner/me', '/api/admin/stores', '/api/admin/stats', '/api/admin/products', '/api/admin/keys', '/api/admin/me', '/api/v1/stores', '/api/v1/products'])
  test(`${url} needs a login or a key`, async () => assert.equal(await guest().status('GET', url), 401));

test('an owner session does not open the admin area, nor the other way round', async () => {
  const email = `${randomUUID()}@test.local`, o = await owner(email);
  assert.equal(await o.status('GET', '/api/admin/stores'), 401);
  assert.equal(await o.status('POST', '/api/admin/categories', { name: 'x' }), 401);
  assert.equal(await o.status('POST', '/api/admin/login', { email, password: PASSWORD }), 401);
  o.cookies.set('bulut.admin', o.cookies.get('bulut.owner')!);
  assert.equal(await o.status('GET', '/api/admin/stores'), 401);
  assert.equal(await (await admin()).status('GET', '/api/owner/products'), 401);
});

test('changes without the custom header are refused', async () => {
  const c = await owner();
  c.headers = {};
  assert.equal(await c.status('PUT', '/api/owner/store', { name: 'x', city: 'y' }), 400);
});

test('logging out ends the session on the server too', async () => {
  const c = await owner(), old = c.cookies.get('bulut.owner')!;
  await c.ok('POST', '/api/owner/logout');
  c.cookies.set('bulut.owner', old);
  assert.equal(await c.status('GET', '/api/owner/me'), 401);
});

test('the session cookie is hidden from scripts and other sites, and secure on https', async () => {
  const c = guest(), body = { fullName: 'x', email: `${randomUUID()}@test.local`, password: PASSWORD };
  assert.match((await c.send('POST', '/api/owner/register', body)).headers.getSetCookie()[0], /HttpOnly; SameSite=Strict/);
  c.headers['X-Forwarded-Proto'] = 'https';
  assert.match((await c.send('POST', '/api/owner/login', body)).headers.getSetCookie()[0], /; Secure/);
});

test('odd input gets a 4xx answer, never a server error', async () => {
  const { c } = await ownerWithStore(), g = guest(), a = await admin(), cat = await category('odd ' + randomUUID());
  const answers = [
    await g.status('GET', '/api/public/products/not-an-id'), await g.status('GET', '/api/public/stores/%00'), await g.status('GET', '/api/nope'), await g.status('GET', '/media/..%2F..%2F.env'),
    await c.status('POST', '/api/owner/products', { name: 5 }), await c.status('POST', '/api/owner/products', { name: 'x', price: '5' }), await c.status('POST', '/api/owner/products', { name: 'x', categoryIds: ['1'] }),
    await c.status('POST', '/api/owner/products', []), await c.status('POST', '/api/owner/products/import'), await a.status('PUT', '/api/admin/categories/99999999999', { name: 'x' }), await a.status('PUT', `/api/admin/categories/${cat}`, { name: null })];
  assert.deepEqual(answers, [404, 404, 404, 404, 400, 400, 400, 400, 400, 404, 400]);
  for (const q of ['q=%00', 'page=abc&size=-4', 'minPrice=abc', 'maxPrice=1e400', 'sort=x;drop', "q='%25_\\", 'category=%00'])
    assert.equal(await g.status('GET', '/api/public/products?' + q), 200, q);
  await c.addProduct('nul\0name');
  assert.ok(await c.product('nulname'));
});
