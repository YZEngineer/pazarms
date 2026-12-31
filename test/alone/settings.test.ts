// Runs after the other files: the setting is for the whole platform, and they count on stores waiting.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { admin, Client, guest, ownerWithStore, unique } from '../client.ts';

test('automatic approval shows new stores at once and leaves the older ones as they are', async () => {
  const a = await admin(), before = await ownerWithStore({}, false), stopped = await ownerWithStore({}, false);
  const status = async (o: { c: Client }) => (await o.c.get('/api/owner/store')).status;
  const id = (await a.get('/api/admin/stores?size=60')).items.find((s: { slug: string }) => s.slug === stopped.slug).id;
  await a.ok('PUT', `/api/admin/stores/${id}/status`, { status: 'Inactive' });
  assert.deepEqual(await a.get('/api/admin/settings'), { autoApprove: false });
  assert.deepEqual(await a.ok('PUT', '/api/admin/settings', { autoApprove: true }), { autoApprove: true });
  const during = await ownerWithStore({}, false);
  assert.deepEqual([await status(before), await status(stopped), await status(during)], ['Pending', 'Inactive', 'Active']);
  assert.equal(await guest().status('GET', `/api/public/stores/${during.slug}`), 200);
  await stopped.c.ok('PUT', '/api/owner/store', { name: 'Back ' + unique(), city: 'Bursa' }); // editing is no way around a stop
  assert.equal(await status(stopped), 'Inactive');
  await a.ok('PUT', '/api/admin/settings', { autoApprove: false });
  assert.deepEqual([await status(during), await status(await ownerWithStore({}, false))], ['Active', 'Pending']);
});
