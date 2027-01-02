import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { setupTestDb, makeRequest, cookieHeader } from './helpers';

const ctx = setupTestDb('persistence');
const realFetch = globalThis.fetch;

after(() => {
  globalThis.fetch = realFetch;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  ctx.cleanup();
});

test('failed Blob snapshot persistence surfaces 503 and rolls back the local mutation', async () => {
  // Simulate Vercel Blob being configured with an empty remote snapshot, then
  // failing every PUT so the mutation cannot be made durable.
  process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_teststore_secret';
  const blobCalls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method || 'GET').toUpperCase();
    if (url.includes('vercel.com/api/blob') || url.includes('blob.vercel-storage.com')) {
      blobCalls.push(`${method} ${url.split('?')[0]}`);
      if (method === 'GET' && url.includes('url=')) {
        // Metadata head: snapshot does not exist yet.
        return new Response(
          JSON.stringify({ error: { code: 'not_found', message: 'Blob not found' } }),
          { status: 404, headers: { 'content-type': 'application/json' } }
        );
      }
      if (method === 'PUT') {
        return new Response(
          JSON.stringify({ error: { code: 'bad_request', message: 'Forced persistence failure' } }),
          { status: 400, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response('', { status: 404 });
    }
    return realFetch(input as RequestInfo, init);
  }) as typeof fetch;

  const { POST: createRestaurant } = await import('../src/app/api/restaurants/route');
  const res = await createRestaurant(
    makeRequest('/api/restaurants', {
      method: 'POST',
      body: { name: 'Unlucky Diner' },
    })
  );
  assert.equal(res.status, 503);
  const body = (await res.json()) as { error: string };
  assert.match(body.error, /save your changes|try again/i);
  assert.ok(blobCalls.some(call => call.startsWith('PUT ')), 'a Blob PUT was attempted');

  // The local snapshot is rolled back so the failed write is never served as real.
  const dbPath = process.env.DB_PATH!;
  assert.equal(existsSync(dbPath), false);

  // A subsequent read recreates an empty database: the restaurant does not exist.
  const { GET: listRestaurants } = await import('../src/app/api/restaurants/route');
  const list = await listRestaurants(
    makeRequest('/api/restaurants', {
      cookie: cookieHeader({ owner_key: 'whatever-key-1234567890' }),
    })
  );
  assert.equal(list.status, 200);
  const listData = (await list.json()) as { restaurants: unknown[] };
  assert.equal(listData.restaurants.length, 0);
});
