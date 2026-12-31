import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { category, file, guest, ownerWithStore, PNG, setStatus, unique } from './client.ts';

const PHOTO = readFileSync(new URL('../apps/api/demo/tomato.webp', import.meta.url));

test('lists get a smaller picture, and it goes away with the product', async () => {
  const { c } = await ownerWithStore(), id = await c.addProduct('photo'), g = guest();
  const { url } = await c.ok('POST', `/api/owner/products/${id}/images`, file(PHOTO, 'a.webp'));
  const size = async (q: string) => (await (await g.send('GET', url + q)).arrayBuffer()).byteLength;
  // Asked for ten times at once, as a page with many visitors does.
  const small = await Promise.all(Array.from({ length: 10 }, () => size('?w=480')));
  assert.equal(new Set(small).size, 1);
  assert.ok(small[0] > 500 && small[0] < PHOTO.length, `${small[0]} of ${PHOTO.length}`);
  for (const q of ['?w=481', '?w=99999', '?w=../x', '?w=']) assert.equal(await size(q), PHOTO.length); // only the sizes we use
  await c.ok('DELETE', `/api/owner/products/${id}`);
  for (const q of ['', '?w=480', '?w=960']) assert.equal(await g.status('GET', url + q), 404);
});

test('shop windows and categories show only what visitors may see', async () => {
  const name = 'kind ' + unique(), cat = await category(name), { c, slug } = await ownerWithStore({}, false), g = guest();
  const id = await c.addProduct('window', 5, true, cat);
  await c.ok('POST', `/api/owner/products/${id}/images`, file(PNG, 'a.png'));
  const kind = async () => (await g.get('/api/public/categories')).find((x: { name: string }) => x.name === name);
  const hidden = await kind();
  assert.deepEqual([hidden.productCount, hidden.imageUrl], [0, null]);
  await setStatus(slug, 'Active');
  const shown = await kind(), store = (await g.get('/api/public/stores?size=60')).items.find((x: { slug: string }) => x.slug === slug);
  assert.equal(shown.productCount, 1);
  assert.equal(store.imageUrls.length, 1);
  assert.equal(shown.imageUrl, null); // a category's picture is its own; it never changes with what shops add
});

test('the owner sees what is missing, only in their own products', async () => {
  const { c } = await ownerWithStore(), { c: other } = await ownerWithStore();
  await other.addProduct('not mine');
  await c.addProduct('no price'); await c.addProduct('off', 3, false);
  const id = await c.addProduct('complete', 4);
  await c.ok('POST', `/api/owner/products/${id}/images`, file(PNG, 'a.png'));
  assert.deepEqual(await c.get('/api/owner/summary'), { products: 3, available: 2, noPrice: 1, noImage: 2 });
  assert.deepEqual(await c.names('/api/owner/products?only=noPrice'), ['no price']);
  assert.deepEqual(await c.names('/api/owner/products?only=off'), ['off']);
  assert.deepEqual((await c.names('/api/owner/products?only=noImage')).sort(), ['no price', 'off']);
  assert.equal(await guest().status('GET', '/api/owner/summary'), 401);
});

test('search puts names before descriptions', async () => {
  const { c, slug } = await ownerWithStore();
  await c.addProduct('zeytin yağı');
  await c.ok('POST', '/api/owner/products', { name: 'salata', description: 'zeytin ile' }); // newer, but only described
  assert.deepEqual(await guest().names(`/api/public/products?store=${slug}&q=zeytin`), ['zeytin yağı', 'salata']);
});

test('clothes, shoes, perfumes and home goods are there from the start, each with its picture', async () => {
  const all = await guest().get('/api/public/categories');
  const found = ['ملابس', 'أحذية', 'عطور', 'أدوات منزلية'].map(n => all.find((x: { name: string }) => x.name === n));
  assert.deepEqual(found.map(x => x && [x.nameTr, x.imageUrl]), [['Giyim', '/kinds/clothes.webp'], ['Ayakkabı', '/kinds/shoes.webp'], ['Parfüm', '/kinds/perfume.webp'], ['Ev gereçleri', '/kinds/home.webp']]);
  for (const x of found) assert.ok(existsSync(new URL('../apps/shop/public' + x.imageUrl, import.meta.url)), x.imageUrl);
});
