import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import {
  setupTestDb,
  makeRequest,
  jsonBody,
  createGuestRestaurant,
  cookieHeader,
} from './helpers';

const ctx = setupTestDb('uploads');

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  return Buffer.concat([len, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
}

function makePng(width: number, height: number): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', Buffer.from([0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01])),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function uploadForm(bytes: Buffer, name = 'photo.png', type = 'image/png'): FormData {
  const form = new FormData();
  form.set('file', new File([new Uint8Array(bytes)], name, { type }));
  return form;
}

after(() => {
  // Remove local dev uploads created by this test file.
  try {
    rmSync(join(process.cwd(), 'public', 'uploads'), { recursive: true, force: true });
  } catch {
    // ignore
  }
  ctx.cleanup();
});

test('uploads validate ownership, real image content and dimensions', async () => {
  const guest = await createGuestRestaurant('Upload Bistro');
  const { POST, GET } = await import('../src/app/api/uploads/route');

  const anon = await POST(
    makeRequest(`/api/uploads?slug=${guest.slug}`, { method: 'POST', form: uploadForm(makePng(10, 10)) })
  );
  assert.equal(anon.status, 403);

  // A forged credential cookie is rejected before the body is read/parsed.
  const forgedEarly = await POST(
    makeRequest(`/api/uploads?slug=${guest.slug}`, {
      method: 'POST',
      rawBody: 'x'.repeat(2 * 1024 * 1024),
      headers: { 'content-type': 'application/json' },
      cookie: cookieHeader({ owner_key: 'wrong-key-1234567890' }),
    })
  );
  assert.equal(forgedEarly.status, 403);

  const wrongOwner = await POST(
    makeRequest(`/api/uploads?slug=${guest.slug}`, {
      method: 'POST',
      form: uploadForm(makePng(10, 10)),
      cookie: cookieHeader({ owner_key: 'wrong-key-1234567890' }),
    })
  );
  assert.equal(wrongOwner.status, 403);

  const missingSlug = await POST(
    makeRequest('/api/uploads', {
      method: 'POST',
      form: uploadForm(makePng(10, 10)),
      cookie: guest.cookie,
    })
  );
  assert.equal(missingSlug.status, 400);

  const fake = await POST(
    makeRequest(`/api/uploads?slug=${guest.slug}`, {
      method: 'POST',
      form: uploadForm(Buffer.from('<script>alert(1)</script>not an image'), 'evil.png'),
      cookie: guest.cookie,
    })
  );
  assert.equal(fake.status, 400);

  const truncated = await POST(
    makeRequest(`/api/uploads?slug=${guest.slug}`, {
      method: 'POST',
      form: uploadForm(makePng(100, 100).subarray(0, 40)),
      cookie: guest.cookie,
    })
  );
  assert.equal(truncated.status, 400);

  const huge = await POST(
    makeRequest(`/api/uploads?slug=${guest.slug}`, {
      method: 'POST',
      form: uploadForm(makePng(9000, 9000)),
      cookie: guest.cookie,
    })
  );
  assert.equal(huge.status, 400);

  const tooLarge = await POST(
    makeRequest(`/api/uploads?slug=${guest.slug}`, {
      method: 'POST',
      form: uploadForm(Buffer.alloc(4 * 1024 * 1024 + 1, 1)),
      cookie: guest.cookie,
    })
  );
  assert.equal(tooLarge.status, 413);

  const ok = await POST(
    makeRequest(`/api/uploads?slug=${guest.slug}`, {
      method: 'POST',
      form: uploadForm(makePng(640, 480)),
      cookie: guest.cookie,
    })
  );
  assert.equal(ok.status, 200);
  const okData = await jsonBody<{ url: string; width: number; height: number }>(ok);
  assert.equal(okData.width, 640);
  assert.equal(okData.height, 480);
  assert.match(okData.url, /^\/api\/uploads\?file=/);

  const served = await GET(makeRequest(okData.url));
  assert.equal(served.status, 200);
  assert.equal(served.headers.get('content-type'), 'image/png');
  assert.equal(served.headers.get('x-content-type-options'), 'nosniff');
  assert.match(served.headers.get('cache-control') || '', /immutable/);
  const servedBytes = Buffer.from(await served.arrayBuffer());
  assert.equal(servedBytes[0], 0x89);
  assert.equal(servedBytes[1], 0x50);

  // Path traversal / invalid file names in the proxy are rejected.
  const traversal = await GET(makeRequest('/api/uploads?file=../../etc/passwd'));
  assert.equal(traversal.status, 404);
});
