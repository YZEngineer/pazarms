import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { admin, category, guest, ownerWithStore, setStatus, unique } from './client.ts';

test('only approved stores and their products are public', async () => {
  const { c, slug } = await ownerWithStore({}, false), g = guest();
  await c.addProduct('hidden');
  let id = '';
  const visible = async (yes: boolean) => {
    assert.equal(await g.status('GET', `/api/public/stores/${encodeURIComponent(slug)}`), yes ? 200 : 404);
    const { items } = await g.get(`/api/public/products?store=${slug}`);
    assert.equal(items.length, yes ? 1 : 0);
    id = items[0]?.id ?? id;
    if (id) assert.equal(await g.status('GET', `/api/public/products/${id}`), yes ? 200 : 404);
  };
  await visible(false);
  await setStatus(slug, 'Active');
  await visible(true);
  await c.ok('PUT', '/api/owner/store', { name: 'renamed', city: 'x' }); // an edit must not undo the approval
  await visible(true);
  await setStatus(slug, 'Inactive');
  await visible(false);
});

test('filters by category, price, text and availability', async () => {
  const name = 'مشروبات ' + unique(), cat = await category(name), { c, slug } = await ownerWithStore(), g = guest(), u = `/api/public/products?store=${slug}&`;
  await c.addProduct('Tea 100%', 10, true, cat); await c.addProduct('Coffee', 50); await c.addProduct('Water', null, false, cat);
  const sorted = async (q: string) => (await g.names(u + q)).sort();
  assert.deepEqual(await sorted('category=' + encodeURIComponent(name.replace(' ', '-'))), ['Tea 100%', 'Water']);
  assert.deepEqual(await g.names(u + 'maxPrice=20'), ['Tea 100%']);
  assert.deepEqual(await g.names(u + 'minPrice=20&maxPrice=60'), ['Coffee']);
  assert.deepEqual(await g.names(u + 'q=100%25'), ['Tea 100%']);
  assert.deepEqual(await g.names(u + 'q=coffEE'), ['Coffee']);
  assert.deepEqual(await sorted('available=true'), ['Coffee', 'Tea 100%']);
  assert.deepEqual(await g.names(u + 'sort=price'), ['Tea 100%', 'Coffee', 'Water']);
  assert.deepEqual(await g.names(u + 'sort=-price'), ['Coffee', 'Tea 100%', 'Water']);
});

test('location search uses real distance', async () => {
  // About 0, 5.6 and 111 km from the search point.
  const { c: near } = await ownerWithStore({ name: 'Geo near', latitude: 10, longitude: 10 }), { c: mid } = await ownerWithStore({ name: 'Geo mid', latitude: 10.05, longitude: 10 });
  await ownerWithStore({ name: 'Geo far', latitude: 11, longitude: 10 });
  await near.addProduct('Near product'); await mid.addProduct('Mid product');
  const g = guest();
  assert.deepEqual(await g.names('/api/public/stores?lat=10&lng=10&km=10'), ['Geo near', 'Geo mid']);
  assert.deepEqual(await g.names('/api/public/stores?lat=10&lng=10&km=5'), ['Geo near']);
  assert.deepEqual(await g.names('/api/public/products?lat=10&lng=10&km=5'), ['Near product']);
  assert.equal((await g.get('/api/public/stores?lat=10&lng=10&km=10')).items[1].distanceKm, 5.6);
  assert.equal(await g.status('GET', '/api/public/stores?lat=10'), 400);
});

for (const [name, query] of [['IŞIK Çay', 'ışık'], ['IŞIK Çay', 'işik çay'], ['İncir', 'incir'], ['أرز مصرية', 'ارز مصريه'], ['حلوى', 'حلوي']])
  test(`"${query}" finds "${name}"`, async () => {
    const { c, slug } = await ownerWithStore(), q = 'q=' + encodeURIComponent(query);
    await c.addProduct(name); await c.addProduct('other');
    assert.deepEqual(await guest().names(`/api/public/products?store=${slug}&${q}`), [name]);
    assert.deepEqual(await c.names('/api/owner/products?' + q), [name]);
  });

test('filters by city', async () => {
  const { c } = await ownerWithStore({ name: 'City store', city: 'Izmir' });
  await c.addProduct('City product');
  assert.deepEqual(await guest().names('/api/public/stores?city=Izmir'), ['City store']);
  assert.deepEqual(await guest().names('/api/public/products?city=Izmir'), ['City product']);
  assert.ok((await guest().get('/api/public/cities')).includes('Izmir'));
});

test('categories can be managed but not deleted while used', async () => {
  const id = await category('قسم'), a = await admin();
  assert.equal(await a.status('POST', '/api/admin/categories', { name: 'قسم' }), 400);
  await a.ok('PUT', `/api/admin/categories/${id}`, { name: 'قسم جديد', sortOrder: 2 });
  const { c } = await ownerWithStore(), product = await c.addProduct('x', null, true, id);
  assert.equal(await a.status('DELETE', `/api/admin/categories/${id}`), 409);
  await c.ok('DELETE', `/api/owner/products/${product}`);
  assert.equal(await a.status('DELETE', `/api/admin/categories/${id}`), 204);
});

test('the admin finds a store by its owner’s email', async () => {
  const { c, slug } = await ownerWithStore({}, false), { email } = await c.get('/api/owner/me'), { items } = await (await admin()).get('/api/admin/stores?q=' + email);
  assert.deepEqual(items.map((s: { slug: string; ownerEmail: string; status: string }) => [s.slug, s.ownerEmail, s.status]), [[slug, email, 'Pending']]);
});

test('a store cannot be set back to pending', async () => {
  const a = await admin();
  assert.equal(await a.status('PUT', `/api/admin/stores/${randomUUID()}/status`, { status: 'Pending' }), 400);
  assert.equal(await a.status('PUT', `/api/admin/stores/${randomUUID()}/status`, { status: 'Active' }), 404);
});

test('products sort by the nearest shop, then the cheapest', async () => {
  const word = 'near' + unique(), g = guest();
  const add = async (latitude: number | null, ...prices: (number | null)[]) => { const { c } = await ownerWithStore({ latitude, longitude: latitude === null ? null : 29 }); for (const p of prices) await c.addProduct(`${word} ${latitude} ${p}`, p); };
  await add(41, 1); await add(40.1, 9, null, 5); await add(null, 2);
  const u = `/api/public/products?q=${word}`, at = '&lat=40&lng=29&km=500';
  assert.deepEqual(await g.names(`${u}${at}&sort=near`), [`${word} 40.1 5`, `${word} 40.1 9`, `${word} 40.1 null`, `${word} 41 1`]); // a shop without a location can't be near
  assert.deepEqual((await g.get(`${u}${at}&sort=near`)).items.map((x: { distanceKm: number }) => Math.round(x.distanceKm)), [11, 11, 11, 111]);
  assert.deepEqual((await g.names(`${u}&sort=price`)).slice(0, 3), [`${word} 41 1`, `${word} null 2`, `${word} 40.1 5`]);
  assert.deepEqual((await g.names(`${u}${at}&sort=price`)).slice(0, 2), [`${word} 41 1`, `${word} 40.1 5`]);
  assert.equal((await g.get(`${u}&sort=near`)).total, 5); // without a location it falls back to the newest
});

test('knowing where the visitor is hides no shop until a distance is chosen', async () => {
  const word = 'all' + unique(), g = guest(), u = `/api/public/products?q=${word}&lat=40&lng=29`;
  for (const [latitude, price] of [[null, 1], [41, 2], [40.1, 3]] as const) { const { c } = await ownerWithStore({ latitude, longitude: latitude === null ? null : 29 }); await c.addProduct(`${word} ${price}`, price); }
  assert.deepEqual(await g.names(`${u}&sort=near`), [`${word} 3`, `${word} 2`, `${word} 1`]); // the shop without a location comes last
  assert.deepEqual(await g.names(`${u}&sort=price`), [`${word} 1`, `${word} 2`, `${word} 3`]);
  assert.deepEqual((await g.get(`${u}&sort=price`)).items.map((x: { distanceKm: number | null }) => x.distanceKm && Math.round(x.distanceKm)), [null, 111, 11]);
  assert.deepEqual(await g.names(`${u}&sort=price&km=25`), [`${word} 3`]);
  assert.equal(await g.status('GET', '/api/public/stores?lat=40&lng=29&km=0'), 400);
});

test('search results carry what is needed to reach the shop, and nothing about its owner', async () => {
  const word = 'reach' + unique(), full = await ownerWithStore({ phone: '0500 000 00 77', address: 'Street 1', latitude: 40, longitude: 29 }), bare = await ownerWithStore();
  await full.c.addProduct(word, 5); await bare.c.addProduct(word);
  const { items } = await guest().get(`/api/public/products?q=${word}`), of = (slug: string) => items.find((x: { storeSlug: string }) => x.storeSlug === slug);
  const pick = ({ phone, address, latitude, longitude, price, distanceKm }: Record<string, unknown>) => [phone, address, latitude, longitude, price, distanceKm];
  assert.deepEqual(pick(of(full.slug)), ['0500 000 00 77', 'Street 1', 40, 29, 5, null]);
  assert.deepEqual(pick(of(bare.slug)), [null, null, null, null, null, null]);
  assert.ok(!JSON.stringify(items).includes('@test.local'));
});
