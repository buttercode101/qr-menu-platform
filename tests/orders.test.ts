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

const ctx = setupTestDb('orders');
after(() => ctx.cleanup());

async function setupRestaurant() {
  const guest = await createGuestRestaurant('Orderly Kitchen');
  const { menuId } = await getMenus(guest.slug, guest.cookie);
  const cat = await createCategory(menuId!, 'Mains', guest.cookie);
  assert.equal(cat.res.status, 200);
  const burger = await createItem(
    menuId!,
    { name: 'Smash Burger', price: 14.5, category_id: cat.data.id },
    guest.cookie
  );
  assert.equal(burger.res.status, 200);
  const fries = await createItem(menuId!, { name: 'Fries', price: 4.25 }, guest.cookie);
  assert.equal(fries.res.status, 200);
  return { guest, menuId: menuId!, categoryId: cat.data.id, burgerId: burger.data.id, friesId: fries.data.id };
}

test('orders resolve prices server-side and are idempotent by client_token', async () => {
  const { guest, burgerId, friesId } = await setupRestaurant();
  const { POST: createOrder, GET: listOrders } = await import('../src/app/api/orders/route');

  const token = 'checkout-attempt-0001';
  const payload = {
    restaurant_id: guest.id,
    order_type: 'dine_in',
    table_number: '12',
    customer_name: 'Sam',
    client_token: token,
    items: [
      { item_id: burgerId, quantity: 2, unit_price: 0.01 },
      { item_id: friesId, quantity: 1, unit_price: 0 },
    ],
  };

  const first = await createOrder(makeRequest('/api/orders', { method: 'POST', body: payload }));
  assert.equal(first.status, 200);
  const order = await jsonBody<{ id: string; order_number: number; total_amount: number; duplicate: boolean }>(first);
  assert.equal(order.total_amount, 33.25); // 2*14.5 + 4.25
  assert.equal(order.duplicate, false);
  assert.ok(order.order_number >= 10000);

  const retry = await createOrder(makeRequest('/api/orders', { method: 'POST', body: payload }));
  assert.equal(retry.status, 200);
  const dup = await jsonBody<{ id: string; duplicate: boolean }>(retry);
  assert.equal(dup.id, order.id);
  assert.equal(dup.duplicate, true);

  // Only one order exists for that token.
  const ownerList = await listOrders(
    makeRequest('/api/orders', { cookie: guest.cookie })
  );
  const listData = await jsonBody<{ orders: { id: string; client_token?: string }[] }>(ownerList);
  assert.equal(listData.orders.filter(o => o.id === order.id).length, 1);

  // Another attempt with a different token creates a distinct order.
  const second = await createOrder(
    makeRequest('/api/orders', {
      method: 'POST',
      body: { ...payload, client_token: 'checkout-attempt-0002' },
    })
  );
  const secondData = await jsonBody<{ id: string; duplicate: boolean }>(second);
  assert.notEqual(secondData.id, order.id);
  assert.equal(secondData.duplicate, false);
});

test('order validation rejects bad items, unpublished menus and closed restaurants', async () => {
  const { guest, menuId, burgerId } = await setupRestaurant();
  const { POST: createOrder } = await import('../src/app/api/orders/route');
  const { PATCH: patchItem } = await import('../src/app/api/menus/[menuId]/items/[itemId]/route');
  const { PATCH: patchRestaurant } = await import('../src/app/api/restaurants/[slug]/route');
  const { POST: createMenu } = await import('../src/app/api/restaurants/[slug]/menus/route');

  const missing = await createOrder(
    makeRequest('/api/orders', {
      method: 'POST',
      body: { restaurant_id: guest.id, items: [{ item_id: 'nope', quantity: 1 }] },
    })
  );
  assert.equal(missing.status, 400);

  const empty = await createOrder(
    makeRequest('/api/orders', { method: 'POST', body: { restaurant_id: guest.id, items: [] } })
  );
  assert.equal(empty.status, 400);

  // Item from an unpublished (draft) menu cannot be ordered even by ID.
  const draftRes = await createMenu(
    makeRequest(`/api/restaurants/${guest.slug}/menus`, {
      method: 'POST',
      body: { title: 'Secret Draft', is_published: false },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ slug: guest.slug }) }
  );
  const draftId = (await jsonBody<{ id: string }>(draftRes)).id;
  const secret = await createItem(draftId, { name: 'Secret Steak', price: 99 }, guest.cookie);
  const secretOrder = await createOrder(
    makeRequest('/api/orders', {
      method: 'POST',
      body: { restaurant_id: guest.id, items: [{ item_id: secret.data.id, quantity: 1 }] },
    })
  );
  assert.equal(secretOrder.status, 400);

  // Sold-out items are rejected.
  const patchRes = await patchItem(
    makeRequest(`/api/menus/${menuId}/items/${burgerId}`, {
      method: 'PATCH',
      body: { is_available: false },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ menuId, itemId: burgerId }) }
  );
  assert.equal(patchRes.status, 200);
  const soldOut = await createOrder(
    makeRequest('/api/orders', {
      method: 'POST',
      body: { restaurant_id: guest.id, items: [{ item_id: burgerId, quantity: 1 }] },
    })
  );
  assert.equal(soldOut.status, 409);

  await patchItem(
    makeRequest(`/api/menus/${menuId}/items/${burgerId}`, {
      method: 'PATCH',
      body: { is_available: true },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ menuId, itemId: burgerId }) }
  );

  // Restaurants that paused ordering refuse new orders.
  await patchRestaurant(
    makeRequest(`/api/restaurants/${guest.slug}`, {
      method: 'PATCH',
      body: { accepting_orders: false },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ slug: guest.slug }) }
  );
  const closed = await createOrder(
    makeRequest('/api/orders', {
      method: 'POST',
      body: { restaurant_id: guest.id, items: [{ item_id: burgerId, quantity: 1 }] },
    })
  );
  assert.equal(closed.status, 409);
});

test('legacy ordering POST is retired and kitchen flow works', async () => {
  const { guest, burgerId } = await setupRestaurant();
  const { POST: createOrder } = await import('../src/app/api/orders/route');
  const legacy = await import('../src/app/api/orders/[restaurantSlug]/route');
  const tracking = await import('../src/app/api/public/orders/[orderId]/route');

  const legacyRes = await legacy.POST();
  assert.equal(legacyRes.status, 410);

  const placed = await createOrder(
    makeRequest('/api/orders', {
      method: 'POST',
      body: {
        restaurant_id: guest.id,
        customer_name: 'Alex',
        notes: 'No onions',
        client_token: 'kitchen-flow-token-1',
        items: [{ item_id: burgerId, quantity: 1 }],
      },
    })
  );
  const order = await jsonBody<{ id: string; order_number: number }>(placed);
  assert.equal(placed.status, 200);

  const track1 = await tracking.GET(
    makeRequest(`/api/public/orders/${order.id}`),
    { params: Promise.resolve({ orderId: order.id }) }
  );
  const trackData1 = await jsonBody<{ order: { status: string; items: { name: string }[] } }>(track1);
  assert.equal(trackData1.order.status, 'PENDING');
  assert.equal(trackData1.order.items[0].name, 'Smash Burger');

  // Kitchen feed requires ownership.
  const anonFeed = await legacy.GET(
    makeRequest(`/api/orders/${guest.slug}`),
    { params: Promise.resolve({ restaurantSlug: guest.slug }) }
  );
  assert.equal(anonFeed.status, 403);

  const feed = await legacy.GET(
    makeRequest(`/api/orders/${guest.slug}`, { cookie: guest.cookie }),
    { params: Promise.resolve({ restaurantSlug: guest.slug }) }
  );
  assert.equal(feed.status, 200);
  const feedData = await jsonBody<{
    orders: { id: string; status: string; items: { name: string; quantity: number }[] }[];
    requests: unknown[];
  }>(feed);
  const feedOrder = feedData.orders.find(o => o.id === order.id);
  assert.ok(feedOrder);
  assert.equal(feedOrder!.items[0].name, 'Smash Burger');

  // Another guest cannot update the status.
  const denied = await legacy.PATCH(
    makeRequest(`/api/orders/${guest.slug}`, {
      method: 'PATCH',
      body: { order_id: order.id, status: 'PREPARING' },
      cookie: 'owner_key=wrong-key-1234567890',
    }),
    { params: Promise.resolve({ restaurantSlug: guest.slug }) }
  );
  assert.equal(denied.status, 403);

  const advance = await legacy.PATCH(
    makeRequest(`/api/orders/${guest.slug}`, {
      method: 'PATCH',
      body: { order_id: order.id, status: 'PREPARING' },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ restaurantSlug: guest.slug }) }
  );
  assert.equal(advance.status, 200);

  const track2 = await tracking.GET(
    makeRequest(`/api/public/orders/${order.id}`),
    { params: Promise.resolve({ orderId: order.id }) }
  );
  assert.equal((await jsonBody<{ order: { status: string } }>(track2)).order.status, 'PREPARING');

  const badStatus = await legacy.PATCH(
    makeRequest(`/api/orders/${guest.slug}`, {
      method: 'PATCH',
      body: { order_id: order.id, status: 'EATEN' },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ restaurantSlug: guest.slug }) }
  );
  assert.equal(badStatus.status, 400);

  // Service request → owner resolves it.
  const { POST: service } = await import('../src/app/api/public/service/[slug]/route');
  const serviceRes = await service(
    makeRequest(`/api/public/service/${guest.slug}`, {
      method: 'POST',
      body: { type: 'waiter', table_number: '4' },
    }),
    { params: Promise.resolve({ slug: guest.slug }) }
  );
  assert.equal(serviceRes.status, 200);
  const reqData = await jsonBody<{ request: { id: string; status: string }; duplicate?: boolean }>(serviceRes);
  assert.equal(reqData.request.status, 'OPEN');

  // Accidental double-tap within 90s collapses into the same request.
  const again = await service(
    makeRequest(`/api/public/service/${guest.slug}`, {
      method: 'POST',
      body: { type: 'waiter', table_number: '4' },
    }),
    { params: Promise.resolve({ slug: guest.slug }) }
  );
  const againData = await jsonBody<{ request: { id: string }; duplicate?: boolean }>(again);
  assert.equal(againData.request.id, reqData.request.id);
  assert.equal(againData.duplicate, true);

  const resolve = await legacy.PATCH(
    makeRequest(`/api/orders/${guest.slug}`, {
      method: 'PATCH',
      body: { request_id: reqData.request.id },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ restaurantSlug: guest.slug }) }
  );
  const resolveData = await jsonBody<{ status: string }>(resolve);
  assert.equal(resolve.status, 200);
  assert.equal(resolveData.status, 'RESOLVED');
});
