import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  setupTestDb,
  makeRequest,
  jsonBody,
  createGuestRestaurant,
  getMenus,
  createCategory,
  createItem,
} from './helpers';

const ctx = setupTestDb('e2e');
after(() => ctx.cleanup());

test('full owner → customer → kitchen journey', async () => {
  // Owner (guest mode) creates a restaurant and menu.
  const guest = await createGuestRestaurant('Journey Bistro');
  const { menuId } = await getMenus(guest.slug, guest.cookie);
  const category = await createCategory(menuId!, 'Dinner', guest.cookie);
  const dish = await createItem(
    menuId!,
    { name: 'Roast Chicken', price: 18.75, description: 'Herb roasted', category_id: category.data.id },
    guest.cookie
  );
  assert.equal(dish.res.status, 200);

  // Owner creates a QR code and verifies scan counts.
  const { POST: createQr, GET: listQr } = await import('../src/app/api/qr-codes/[slug]/route');
  const { POST: scanQr } = await import('../src/app/api/qr-codes/[slug]/scan/route');
  const qrRes = await createQr(
    makeRequest(`/api/qr-codes/${guest.slug}`, {
      method: 'POST',
      body: { mode: 'table', label: 'Patio 1', target_url: `/m/${guest.slug}?mode=table` },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ slug: guest.slug }) }
  );
  assert.equal(qrRes.status, 200);
  const qrId = (await jsonBody<{ id: string }>(qrRes)).id;

  const scan = await scanQr(
    makeRequest(`/api/qr-codes/${guest.slug}/scan`, {
      method: 'POST',
      body: { qr_id: qrId },
    }),
    { params: Promise.resolve({ slug: guest.slug }) }
  );
  assert.equal(scan.status, 200);
  const scanData = await jsonBody<{ counted: boolean; scans: number }>(scan);
  assert.equal(scanData.counted, true);
  assert.equal(scanData.scans, 1);

  const listQrRes = await listQr(
    makeRequest(`/api/qr-codes/${guest.slug}`, { cookie: guest.cookie }),
    { params: Promise.resolve({ slug: guest.slug }) }
  );
  const listQrData = await jsonBody<{ qr_codes: { id: string; scans: number }[] }>(listQrRes);
  assert.equal(listQrData.qr_codes.find(q => q.id === qrId)?.scans, 1);

  // Customer loads the public menu without any cookie.
  const { GET: publicMenu } = await import('../src/app/api/public/menu/[slug]/route');
  const menuRes = await publicMenu(makeRequest(`/api/public/menu/${guest.slug}`), {
    params: Promise.resolve({ slug: guest.slug }),
  });
  assert.equal(menuRes.status, 200);
  const menuData = await jsonBody<{
    restaurant: { id: string; slug: string };
    menus: { items: { id: string; name: string; price: number; category_id: string }[] }[];
  }>(menuRes);
  assert.equal(menuData.restaurant.slug, guest.slug);
  const found = menuData.menus[0].items.find(i => i.name === 'Roast Chicken');
  assert.ok(found);
  assert.equal(found!.price, 18.75);

  // Customer places an order (with an idempotency token).
  const { POST: createOrder } = await import('../src/app/api/orders/route');
  const orderPayload = {
    restaurant_id: menuData.restaurant.id,
    order_type: 'dine_in',
    table_number: '7',
    customer_name: 'Jordan',
    client_token: 'journey-checkout-token',
    items: [{ item_id: found!.id, quantity: 2, unit_price: 1 }],
  };
  const orderRes = await createOrder(
    makeRequest('/api/orders', { method: 'POST', body: orderPayload })
  );
  assert.equal(orderRes.status, 200);
  const order = await jsonBody<{
    id: string;
    order_number: number;
    status: string;
    total_amount: number;
  }>(orderRes);
  assert.equal(order.total_amount, 37.5);
  assert.equal(order.status, 'PENDING');

  // Customer tracks the order publicly.
  const tracking = await import('../src/app/api/public/orders/[orderId]/route');
  const trackPending = await tracking.GET(
    makeRequest(`/api/public/orders/${order.id}`),
    { params: Promise.resolve({ orderId: order.id }) }
  );
  assert.equal(
    (await jsonBody<{ order: { status: string; restaurant: { slug: string } } }>(trackPending)).order.status,
    'PENDING'
  );

  // Kitchen sees the order and moves it through preparation → completion.
  const kitchen = await import('../src/app/api/orders/[restaurantSlug]/route');
  const feed = await kitchen.GET(
    makeRequest(`/api/orders/${guest.slug}`, { cookie: guest.cookie }),
    { params: Promise.resolve({ restaurantSlug: guest.slug }) }
  );
  const feedData = await jsonBody<{ orders: { id: string; items: { name: string; quantity: number }[] }[] }>(
    feed
  );
  const kitchenOrder = feedData.orders.find(o => o.id === order.id);
  assert.ok(kitchenOrder);
  assert.equal(kitchenOrder!.items[0].quantity, 2);

  for (const status of ['PREPARING', 'COMPLETED']) {
    const update = await kitchen.PATCH(
      makeRequest(`/api/orders/${guest.slug}`, {
        method: 'PATCH',
        body: { order_id: order.id, status },
        cookie: guest.cookie,
      }),
      { params: Promise.resolve({ restaurantSlug: guest.slug }) }
    );
    assert.equal(update.status, 200);
  }

  const trackDone = await tracking.GET(
    makeRequest(`/api/public/orders/${order.id}`),
    { params: Promise.resolve({ orderId: order.id }) }
  );
  const doneData = await jsonBody<{ order: { status: string; total_amount: number } }>(trackDone);
  assert.equal(doneData.order.status, 'COMPLETED');
  assert.equal(doneData.order.total_amount, 37.5);

  // Customer leaves a review (rate-limited endpoint) and analytics recorded the order.
  const { POST: review } = await import('../src/app/api/reviews/route');
  const reviewRes = await review(
    makeRequest('/api/reviews', {
      method: 'POST',
      body: { restaurant_id: menuData.restaurant.id, rating: 5, comment: 'Lovely meal' },
    })
  );
  assert.equal(reviewRes.status, 200);
  const { getAll } = await import('../src/lib/db');
  const events = getAll<{ type: string }>(
    'SELECT type FROM analytics_events WHERE restaurant_id = ?',
    [menuData.restaurant.id]
  ).map(e => e.type);
  assert.ok(events.includes('order_created'));
  assert.ok(events.includes('qr_scan'));
  assert.ok(events.includes('review'));
});

test('mutations are serialized and idempotent under concurrency', async () => {
  const { mutateDatabase, run, get } = await import('../src/lib/db');
  const { POST: createOrder } = await import('../src/app/api/orders/route');
  const guest = await createGuestRestaurant('Concurrent Cafe');
  const { menuId } = await getMenus(guest.slug, guest.cookie);
  const item = await createItem(menuId!, { name: 'Espresso', price: 3.5 }, guest.cookie);

  // 25 concurrent read-modify-write transactions must not lose updates.
  run("INSERT INTO analytics_events (id, restaurant_id, type, data) VALUES ('counter-test', ?, 'counter', '{\"n\":0}')", [
    guest.id,
  ]);
  await Promise.all(
    Array.from({ length: 25 }, () =>
      mutateDatabase(() => {
        const row = get<{ data: string }>("SELECT data FROM analytics_events WHERE id = 'counter-test'");
        const n = JSON.parse(row!.data).n + 1;
        run("UPDATE analytics_events SET data = ? WHERE id = 'counter-test'", [JSON.stringify({ n })]);
      })
    )
  );
  const finalCount = JSON.parse(
    get<{ data: string }>("SELECT data FROM analytics_events WHERE id = 'counter-test'")!.data
  ).n;
  assert.equal(finalCount, 25);

  // 10 simultaneous retries with the same client token create exactly one order.
  const payload = {
    restaurant_id: guest.id,
    client_token: 'concurrent-order-token-1',
    items: [{ item_id: item.data.id, quantity: 1 }],
  };
  const responses = await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      createOrder(
        makeRequest('/api/orders', {
          method: 'POST',
          body: payload,
          ip: `10.99.0.${i + 1}`,
        })
      )
    )
  );
  assert.ok(responses.every(r => r.status === 200));
  const bodies = await Promise.all(
    responses.map(r => jsonBody<{ id: string }>(r))
  );
  const uniqueIds = new Set(bodies.map(b => b.id));
  assert.equal(uniqueIds.size, 1);
  const count = get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM orders WHERE restaurant_id = ? AND client_token = 'concurrent-order-token-1'",
    [guest.id]
  )!.n;
  assert.equal(count, 1);

  // Without a token, distinct submissions still create distinct orders.
  const noToken = await Promise.all(
    Array.from({ length: 3 }, (_, i) =>
      createOrder(
        makeRequest('/api/orders', {
          method: 'POST',
          body: { restaurant_id: guest.id, items: [{ item_id: item.data.id, quantity: 1 }] },
          ip: `10.99.1.${i + 1}`,
        })
      )
    )
  );
  const noTokenBodies = await Promise.all(
    noToken.map(r => jsonBody<{ id: string; order_number: number }>(r))
  );
  assert.equal(new Set(noTokenBodies.map(b => b.id)).size, 3);
  assert.equal(new Set(noTokenBodies.map(b => b.order_number)).size, 3);

  // Two independent restaurants can be written concurrently without loss.
  const other = await createGuestRestaurant('Concurrent Bistro');
  const { PATCH: patchRestaurant } = await import('../src/app/api/restaurants/[slug]/route');
  const [writeA, writeB] = await Promise.all([
    patchRestaurant(
      makeRequest(`/api/restaurants/${guest.slug}`, {
        method: 'PATCH',
        body: { name: 'Concurrent Cafe A' },
        cookie: guest.cookie,
      }),
      { params: Promise.resolve({ slug: guest.slug }) }
    ),
    patchRestaurant(
      makeRequest(`/api/restaurants/${other.slug}`, {
        method: 'PATCH',
        body: { name: 'Concurrent Bistro B' },
        cookie: other.cookie,
      }),
      { params: Promise.resolve({ slug: other.slug }) }
    ),
  ]);
  assert.equal(writeA.status, 200);
  assert.equal(writeB.status, 200);
  assert.equal(
    get<{ name: string }>('SELECT name FROM restaurants WHERE id = ?', [guest.id])?.name,
    'Concurrent Cafe A'
  );
  assert.equal(
    get<{ name: string }>('SELECT name FROM restaurants WHERE id = ?', [other.id])?.name,
    'Concurrent Bistro B'
  );
});

test('durable rate limiting blocks repeated attempts from one IP', async () => {
  const { POST: recover } = await import('../src/app/api/auth/recover/route');
  const ip = '203.0.113.55';

  const statuses: number[] = [];
  for (let i = 0; i < 6; i++) {
    const res = await recover(
      makeRequest('/api/auth/recover', {
        method: 'POST',
        body: { key: 'nonexistent-recovery-key-000000' },
        ip,
      })
    );
    statuses.push(res.status);
  }
  assert.deepEqual(statuses.slice(0, 5), [404, 404, 404, 404, 404]);
  assert.equal(statuses[5], 429);

  // Counter is stored in the shared database, not only process memory.
  const { get } = await import('../src/lib/db');
  const row = get<{ hits: number }>(
    "SELECT hits FROM rate_limit_hits WHERE scope = 'auth:recover' AND bucket_key = ?",
    [ip]
  );
  assert.ok(row && row.hits >= 5);

  // A different IP is unaffected.
  const other = await recover(
    makeRequest('/api/auth/recover', {
      method: 'POST',
      body: { key: 'nonexistent-recovery-key-000000' },
      ip: '203.0.113.56',
    })
  );
  assert.equal(other.status, 404);

  // Simultaneous attempts from one IP still enforce the shared counter.
  const burstIp = '203.0.113.77';
  const burst = await Promise.all(
    Array.from({ length: 8 }, () =>
      recover(
        makeRequest('/api/auth/recover', {
          method: 'POST',
          body: { key: 'nonexistent-recovery-key-000000' },
          ip: burstIp,
        })
      )
    )
  );
  const burstStatuses = burst.map(r => r.status);
  assert.ok(burstStatuses.every(s => s === 404 || s === 429));
  assert.equal(burstStatuses.filter(s => s === 404).length, 5);
  assert.equal(burstStatuses.filter(s => s === 429).length, 3);
});
