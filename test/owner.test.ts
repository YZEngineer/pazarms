import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import ExcelJS from 'exceljs';
import { parsePrice } from '../apps/api/lib/sheet.ts';
import { category, Client, file, guest, owner, ownerWithStore, PASSWORD, PNG, sheet, unique } from './client.ts';

const upload = (c: Client, bytes: Buffer, columns = {}) => c.ok('POST', '/api/owner/products/import', file(bytes, 'p.xlsx', columns));

test('register, login and duplicate email', async () => {
  const email = `${randomUUID()}@test.local`, c = guest();
  await owner(email);
  assert.equal(await c.status('POST', '/api/owner/register', { fullName: 'x', email: email.toUpperCase(), password: PASSWORD }), 400);
  assert.equal(await c.status('POST', '/api/owner/register', { fullName: 'x', email: 'a@b.co', password: 'short' }), 400);
  assert.equal(await c.status('POST', '/api/owner/login', { email, password: 'wrong-password' }), 401);
  await c.ok('POST', '/api/owner/login', { email, password: PASSWORD });
  assert.equal((await c.get('/api/owner/me')).email, email);
  await c.ok('POST', '/api/owner/logout');
  assert.equal(await c.status('GET', '/api/owner/me'), 401);
});

test('products need a store first', async () => assert.equal(await (await owner()).status('POST', '/api/owner/products', { name: 'x', isAvailable: true }), 409));

test('a store is saved once and keeps its address when renamed', async () => {
  const c = await owner();
  assert.equal(await c.status('GET', '/api/owner/store'), 204);
  assert.equal(await c.status('PUT', '/api/owner/store', { name: 'x', city: 'y', latitude: 5 }), 400);
  assert.equal(await c.status('PUT', '/api/owner/store', { name: 'x', city: 'y', phone: 'javascript:1' }), 400);
  const name = 'اسم ' + unique(), a = await c.ok('PUT', '/api/owner/store', { name, city: 'y' }), b = await c.ok('PUT', '/api/owner/store', { name: 'new', city: 'y' });
  assert.deepEqual([a.slug, a.status, b.slug, b.name], [name.replace(' ', '-'), 'Pending', a.slug, 'new']);
  assert.notEqual((await ownerWithStore({ name })).slug, a.slug);
});

test('a product can be edited and its price is optional', async () => {
  const cat1 = await category('edit-1'), cat2 = await category('edit-2'), { c } = await ownerWithStore(), id = await c.addProduct('a', null, true, cat1);
  await c.ok('PUT', `/api/owner/products/${id}`, { name: 'b', description: 'd', price: 12.5, isAvailable: false, categoryIds: [cat2] });
  const x = await c.get(`/api/owner/products/${id}`);
  assert.deepEqual([x.name, x.price, x.isAvailable, x.categoryIds], ['b', 12.5, false, [cat2]]);
});

test('bad products are refused', async () => {
  const { c } = await ownerWithStore();
  for (const b of [{ name: ' ' }, { name: 'x', price: -1 }, { name: 'x', categoryIds: [999999] }, { name: 'x'.repeat(201) }]) assert.equal(await c.status('POST', '/api/owner/products', b), 400);
});

test('images are stored as files and removed with the product', async () => {
  const { c } = await ownerWithStore(), id = await c.addProduct('img'), u = `/api/owner/products/${id}/images`;
  const { url } = await c.ok('POST', u, file(PNG, '../../evil.html'));
  assert.match(url, /^\/media\/[0-9a-f]{32}\.png$/);
  assert.equal((await guest().send('GET', url)).headers.get('content-type'), 'image/png');
  assert.equal(await c.status('POST', u, file(Buffer.from('<script>'), 'x.png')), 400);
  assert.equal(await c.status('POST', u, file(Buffer.concat([PNG, Buffer.alloc(6e6)]), 'x.png')), 413);
  // Ten at once must still stop at eight.
  await Promise.all(Array.from({ length: 10 }, () => c.status('POST', u, file(PNG, 'x.png'))));
  assert.equal((await c.get(`/api/owner/products/${id}`)).images.length, 8);
  await c.ok('DELETE', `/api/owner/products/${id}`);
  assert.equal(await guest().status('GET', url), 404);
});

test('a shop’s own file is read with its own columns and heading', async () => {
  await category('مشروبات ساخنة');
  const { c } = await ownerWithStore();
  const r = await upload(c, await sheet(['BULUT MARKET 2026'], ['Barkod', 'ÜRÜN ADI', 'Alış', 'Satış Fiyatı', 'Grup'], [869, 'Çay', 5, '12,50 TL', 'مشروبات ساخنه'], [870, 'Kahve', 9, '', ''], [871, 'Şeker', 9, 'sorunuz', 'yok böyle'], [872, '', 9, 4, '']));
  assert.deepEqual([r.added, r.updated, r.warnings.length], [3, 0, 3]);
  const tea = await c.product('Çay');
  assert.deepEqual([tea.price, tea.isAvailable, tea.categoryIds.length, (await c.product('Şeker')).price], [12.5, true, 1, null]);
  assert.deepEqual(await c.names('/api/owner/products'), ['Çay', 'Kahve', 'Şeker']);
});

test('importing again updates by name and empty cells erase nothing', async () => {
  const { c } = await ownerWithStore(), id = await c.addProduct('شاي', 10), { c: other } = await ownerWithStore();
  await other.addProduct('شاي', 99);
  const r = await upload(c, await sheet(['الاسم', 'السعر', 'متوفر'], ['شاي', '', 'لا'], ['قهوة', 20, ''], ['قهوة', 25, '']));
  assert.deepEqual([r.added, r.updated], [1, 1]);
  const tea = await c.product('شاي');
  assert.deepEqual([tea.id, tea.price, tea.isAvailable, (await c.product('قهوة')).price, (await other.product('شاي')).price], [id, 10, false, 25, 99]);
});

test('unknown titles let the seller pick the columns', async () => {
  const { c } = await ownerWithStore(), f = await sheet(['Kod', 'Mal', 'Tutar'], [1, 'Ekmek', 15]);
  assert.deepEqual((await upload(c, f)).headers, ['Kod', 'Mal', 'Tutar']);
  assert.deepEqual(await c.names('/api/owner/products'), []);
  await upload(c, f, { name: 2, price: 3 });
  assert.equal((await c.product('Ekmek')).price, 15);
});

test('5000 products import and reach the public site; 5001 are refused', async () => {
  const { c, slug } = await ownerWithStore(), rows = Array.from({ length: 5001 }, (_, i) => ['Ürün ' + i, i]);
  assert.equal(await c.status('POST', '/api/owner/products/import', file(await sheet(['Ad', 'Fiyat'], ...rows), 'p.xlsx')), 400);
  assert.equal((await upload(c, await sheet(['Ad', 'Fiyat'], ...rows.slice(1)))).added, 5000);
  assert.equal((await guest().get(`/api/public/products?store=${slug}`)).total, 5000);
});

for (const [text, expected] of [['12,50 TL', 12.5], ['₺1.250,00', 1250], ['1,250.75', 1250.75], ['1.250', 1250], ['١٢٫٥', 12.5], ['40', 40], ['1.234.567', 1234567], ['10-20', null], ['-5', null], ['sorunuz', null], ['5 / 7', null]] as const)
  test(`the price "${text}" is read as ${expected}`, () => assert.equal(parsePrice(text), expected));

test('files that are not excel are refused, and so is a zip that unpacks too big', async () => {
  const { c } = await ownerWithStore();
  assert.equal(await c.status('POST', '/api/owner/products/import', file(Buffer.from('not excel'), 'p.xlsx')), 400);
  const b = new ExcelJS.Workbook();
  b.addWorksheet('x').addRows([['Ad'], ...Array.from({ length: 2100 }, (_, i) => [String(i).padEnd(32000, 'a')])]);
  const bomb = Buffer.from(await b.xlsx.writeBuffer({ zip: { compression: 'DEFLATE' } } as object));
  assert.ok(bomb.length < 5e6, `test file is ${bomb.length} bytes`);
  assert.equal(await c.status('POST', '/api/owner/products/import', file(bomb, 'p.xlsx')), 400);
});

test('messages are Arabic by default and Turkish on request', async () => {
  const c = await owner(), detail = async () => (await (await c.send('POST', '/api/owner/products', { name: 'x' })).json()).detail;
  assert.match(await detail(), /متجرك/);
  c.headers['Accept-Language'] = 'tr'; // the browser's own language must not change the default
  assert.match(await detail(), /متجرك/);
  c.headers['X-Lang'] = 'tr';
  assert.match(await detail(), /mağaza/);
});

for (const [lang, title, cells] of [['ar', 'الاسم', { 1: 'من القالب' }], ['tr', 'Ad', { 1: 'Çay', 3: 12.5, 4: 'Çay ve kahve', 5: 'Hayır' }]] as const)
  test(`the ${lang} excel template can be filled and imported`, async () => {
    if (lang === 'tr') await category('شاي وقهوة', 'Çay ve kahve');
    const { c } = await ownerWithStore(), b = new ExcelJS.Workbook();
    await b.xlsx.load(await (await c.send('GET', '/api/owner/products/import-template?lang=' + lang)).arrayBuffer());
    const s = b.worksheets[0];
    assert.equal(s.getCell(1, 1).value, title);
    for (const [k, v] of Object.entries(cells)) s.getCell(2, +k).value = v;
    assert.equal((await upload(c, Buffer.from(await b.xlsx.writeBuffer()))).added, 1);
    const x = await c.product(cells[1]);
    if (lang === 'tr') assert.deepEqual([x.price, x.isAvailable, x.categoryIds.length], [12.5, false, 1]);
  });
