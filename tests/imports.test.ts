import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  setupTestDb,
  makeRequest,
  jsonBody,
  createGuestRestaurant,
  getMenus,
} from './helpers';

const ctx = setupTestDb('imports');
after(() => ctx.cleanup());

test('imports are transactional, deduplicated and report skipped rows', async () => {
  const guest = await createGuestRestaurant('Import Bistro');
  const { menuId } = await getMenus(guest.slug, guest.cookie);
  const { POST: importMenu } = await import('../src/app/api/menus/[menuId]/items/import/route');
  const { POST: createCategory } = await import('../src/app/api/menus/[menuId]/categories/route');
  const { getAll } = await import('../src/lib/db');

  const firstPayload = {
    categories: [
      {
        name: 'Starters',
        items: [
          { name: 'Crispy Calamari', price: '12,50' },
          { name: 'Garlic Bread', price: 'Rs. 250' },
          { name: 'Garlic Bread', price: 260 }, // duplicate in the same batch
          { name: 'No Price Item' }, // invalid — skipped
        ],
      },
      {
        name: 'Mains',
        items: [
          { name: 'Truffle Burger', price: '1.234,50', is_featured: true, dietary_tags: ['vegetarian'] },
        ],
      },
    ],
  };

  const first = await importMenu(
    makeRequest(`/api/menus/${menuId}/items/import`, {
      method: 'POST',
      body: firstPayload,
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ menuId: menuId! }) }
  );
  assert.equal(first.status, 200);
  const firstData = await jsonBody<{
    categories_created: number;
    items_created: number;
    duplicates_count: number;
    invalid_skipped: number;
  }>(first);
  assert.equal(firstData.categories_created, 2);
  assert.equal(firstData.items_created, 3);
  assert.equal(firstData.duplicates_count, 1);
  assert.equal(firstData.invalid_skipped, 1);

  const items = getAll<{ name: string; price: number; is_featured: number }>(
    'SELECT name, price, is_featured FROM items WHERE menu_id = ? ORDER BY name',
    [menuId]
  );
  const byName = new Map(items.map(i => [i.name, i]));
  assert.equal(byName.get('Crispy Calamari')?.price, 12.5);
  assert.equal(byName.get('Garlic Bread')?.price, 250);
  assert.equal(byName.get('Truffle Burger')?.price, 1234.5);
  assert.equal(byName.get('Truffle Burger')?.is_featured, 1);

  // Re-importing skips existing dishes by default but still imports new ones.
  const second = await importMenu(
    makeRequest(`/api/menus/${menuId}/items/import`, {
      method: 'POST',
      body: {
        categories: [
          {
            name: 'Starters',
            items: [
              { name: 'crispy   calamari', price: 13 }, // duplicate (normalized)
              { name: 'Soup of the Day', price: 6.5 },
            ],
          },
        ],
      },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ menuId: menuId! }) }
  );
  assert.equal(second.status, 200);
  const secondData = await jsonBody<{
    items_created: number;
    categories_created: number;
    categories_reused: number;
    duplicates_count: number;
    duplicates_skipped: { name: string }[];
  }>(second);
  assert.equal(secondData.items_created, 1);
  assert.equal(secondData.duplicates_count, 1);
  assert.equal(secondData.duplicates_skipped[0].name, 'crispy   calamari');
  // Existing "Starters" category is reused instead of duplicated.
  assert.equal(secondData.categories_created, 0);
  assert.equal(secondData.categories_reused, 1);
  assert.equal(
    getAll<{ id: string }>("SELECT id FROM categories WHERE menu_id = ? AND lower(name) = 'starters'", [menuId]).length,
    1
  );

  // All duplicates → friendly 400 and no rows added.
  const before = getAll('SELECT id FROM items WHERE menu_id = ?', [menuId]).length;
  const allDup = await importMenu(
    makeRequest(`/api/menus/${menuId}/items/import`, {
      method: 'POST',
      body: { categories: [{ name: 'Starters', items: [{ name: 'Soup of the Day', price: 6.5 }] }] },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ menuId: menuId! }) }
  );
  assert.equal(allDup.status, 400);
  assert.equal(getAll('SELECT id FROM items WHERE menu_id = ?', [menuId]).length, before);

  // Opting out of dedupe (starter menu behavior) re-adds existing dishes.
  const force = await importMenu(
    makeRequest(`/api/menus/${menuId}/items/import`, {
      method: 'POST',
      body: {
        skip_duplicates: false,
        categories: [{ name: 'Starters', items: [{ name: 'Soup of the Day', price: 7 }] }],
      },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ menuId: menuId! }) }
  );
  assert.equal(force.status, 200);
  const forceData = await jsonBody<{ items_created: number; categories_created: number; categories_reused: number }>(force);
  assert.equal(forceData.items_created, 1);
  assert.equal(forceData.categories_created, 0);
  assert.equal(forceData.categories_reused, 1);
  assert.equal(
    getAll<{ id: string }>("SELECT id FROM items WHERE menu_id = ? AND name = 'Soup of the Day'", [menuId]).length,
    2
  );

  // Over-limit imports fail before creating any category (atomicity).
  const catCountBefore = getAll('SELECT id FROM categories WHERE menu_id = ?', [menuId]).length;
  const hugeItems = Array.from({ length: 301 }, (_, i) => ({ name: `Bulk ${i}`, price: 5 }));
  const huge = await importMenu(
    makeRequest(`/api/menus/${menuId}/items/import`, {
      method: 'POST',
      body: { categories: [{ name: 'Huge', items: hugeItems }] },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ menuId: menuId! }) }
  );
  assert.equal(huge.status, 400);
  assert.equal(getAll('SELECT id FROM categories WHERE menu_id = ?', [menuId]).length, catCountBefore);

  // Non-owners cannot import.
  const denied = await importMenu(
    makeRequest(`/api/menus/${menuId}/items/import`, {
      method: 'POST',
      body: { categories: [{ name: 'Hijack', items: [{ name: 'Bad', price: 1 }] }] },
      cookie: 'owner_key=wrong-key-1234567890',
    }),
    { params: Promise.resolve({ menuId: menuId! }) }
  );
  assert.equal(denied.status, 403);

  // Menu existence check + basic category endpoint still works.
  const cat = await createCategory(
    makeRequest(`/api/menus/${menuId}/categories`, {
      method: 'POST',
      body: { name: 'Desserts' },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ menuId: menuId! }) }
  );
  assert.equal(cat.status, 200);
});

test('imports support preview, update and replace modes without losing history', async () => {
  const guest = await createGuestRestaurant('Mode Bistro');
  const { menuId } = await getMenus(guest.slug, guest.cookie);
  const { POST: importMenu } = await import('../src/app/api/menus/[menuId]/items/import/route');
  const { POST: createOrder } = await import('../src/app/api/orders/route');
  const { DELETE: deleteItem } = await import('../src/app/api/menus/[menuId]/items/[itemId]/route');
  const { GET: tracking } = await import('../src/app/api/public/orders/[orderId]/route');
  const { getAll, get } = await import('../src/lib/db');

  const seed = await importMenu(
    makeRequest(`/api/menus/${menuId}/items/import`, {
      method: 'POST',
      body: {
        categories: [
          {
            name: 'Burgers',
            items: [
              { name: 'Classic Burger', price: 10, description: 'Beef patty' },
              { name: 'Veggie Burger', price: 9 },
            ],
          },
        ],
      },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ menuId: menuId! }) }
  );
  assert.equal(seed.status, 200);
  const burger = get<{ id: string }>(
    "SELECT id FROM items WHERE menu_id = ? AND name = 'Classic Burger'",
    [menuId]
  )!;
  const placed = await createOrder(
    makeRequest('/api/orders', {
      method: 'POST',
      body: {
        restaurant_id: guest.id,
        customer_name: 'Pat',
        notes: 'Extra pickles',
        items: [{ item_id: burger.id, quantity: 1, notes: 'No onion' }],
      },
    })
  );
  assert.equal(placed.status, 200);
  const orderId = (await jsonBody<{ id: string }>(placed)).id;

  // Preview mode reports what would happen and writes nothing.
  const beforeCats = getAll('SELECT id FROM categories WHERE menu_id = ?', [menuId]).length;
  const beforeItems = getAll('SELECT id FROM items WHERE menu_id = ?', [menuId]).length;
  const preview = await importMenu(
    makeRequest(`/api/menus/${menuId}/items/import`, {
      method: 'POST',
      body: {
        mode: 'replace',
        dry_run: true,
        categories: [{ name: 'New Menu', items: [{ name: 'Taco', price: 7 }] }],
      },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ menuId: menuId! }) }
  );
  assert.equal(preview.status, 200);
  const previewData = await jsonBody<{ preview: boolean; items_created: number; changes: { action: string }[] }>(preview);
  assert.equal(previewData.preview, true);
  assert.equal(previewData.items_created, 1);
  assert.equal(previewData.changes[0].action, 'create');
  assert.equal(getAll('SELECT id FROM categories WHERE menu_id = ?', [menuId]).length, beforeCats);
  assert.equal(getAll('SELECT id FROM items WHERE menu_id = ?', [menuId]).length, beforeItems);

  // Update mode updates matching dishes in place, reuses categories and adds new ones.
  const update = await importMenu(
    makeRequest(`/api/menus/${menuId}/items/import`, {
      method: 'POST',
      body: {
        mode: 'update',
        categories: [
          {
            name: 'burgers',
            items: [
              { name: 'classic  burger', price: 12.5, description: 'Now with cheddar' },
              { name: 'Smash Burger', price: 14 },
            ],
          },
        ],
      },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ menuId: menuId! }) }
  );
  assert.equal(update.status, 200);
  const updateData = await jsonBody<{
    items_created: number;
    items_updated: number;
    categories_created: number;
    categories_reused: number;
  }>(update);
  assert.equal(updateData.items_updated, 1);
  assert.equal(updateData.items_created, 1);
  assert.equal(updateData.categories_created, 0);
  assert.equal(updateData.categories_reused, 1);
  const updatedBurger = get<{ price: number; description: string }>(
    'SELECT price, description FROM items WHERE id = ?',
    [burger.id]
  )!;
  assert.equal(updatedBurger.price, 12.5);
  assert.equal(updatedBurger.description, 'Now with cheddar');
  assert.equal(
    getAll<{ id: string }>("SELECT id FROM categories WHERE menu_id = ? AND lower(name) = 'burgers'", [menuId]).length,
    1
  );

  // Replace mode swaps the menu contents; historical order lines survive.
  const replace = await importMenu(
    makeRequest(`/api/menus/${menuId}/items/import`, {
      method: 'POST',
      body: {
        mode: 'replace',
        categories: [{ name: 'Tacos', items: [{ name: 'Al Pastor Taco', price: 6 }] }],
      },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ menuId: menuId! }) }
  );
  assert.equal(replace.status, 200);
  assert.deepEqual(
    getAll<{ name: string }>('SELECT name FROM items WHERE menu_id = ?', [menuId]).map(i => i.name),
    ['Al Pastor Taco']
  );
  assert.deepEqual(
    getAll<{ name: string }>('SELECT name FROM categories WHERE menu_id = ?', [menuId]).map(c => c.name),
    ['Tacos']
  );

  const line = get<{ item_id: string | null; item_name: string; unit_price: number }>(
    'SELECT item_id, item_name, unit_price FROM order_items WHERE order_id = ?',
    [orderId]
  )!;
  assert.equal(line.item_id, null);
  assert.equal(line.item_name, 'Classic Burger');
  assert.equal(line.unit_price, 10);

  const track = await tracking(
    makeRequest(`/api/public/orders/${orderId}`),
    { params: Promise.resolve({ orderId }) }
  );
  const trackData = await jsonBody<{
    order: { items: { name: string }[]; customer_name?: string; notes?: string; table_number?: string };
  }>(track);
  assert.equal(trackData.order.items[0].name, 'Classic Burger');
  assert.equal('customer_name' in trackData.order, false);
  assert.equal('notes' in trackData.order, false);
  assert.equal('table_number' in trackData.order, false);

  // Deleting a dish directly also preserves the historical line.
  const repair = await importMenu(
    makeRequest(`/api/menus/${menuId}/items/import`, {
      method: 'POST',
      body: { categories: [{ name: 'Tacos', items: [{ name: 'Fish Taco', price: 7 }] }] },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ menuId: menuId! }) }
  );
  assert.equal(repair.status, 200);
  const fish = get<{ id: string }>("SELECT id FROM items WHERE menu_id = ? AND name = 'Fish Taco'", [menuId])!;
  const placed2 = await createOrder(
    makeRequest('/api/orders', {
      method: 'POST',
      body: { restaurant_id: guest.id, items: [{ item_id: fish.id, quantity: 2 }] },
    })
  );
  const order2 = await jsonBody<{ id: string }>(placed2);
  const del = await deleteItem(
    makeRequest(`/api/menus/${menuId}/items/${fish.id}`, { method: 'DELETE', cookie: guest.cookie }),
    { params: Promise.resolve({ menuId: menuId!, itemId: fish.id }) }
  );
  assert.equal(del.status, 200);
  const track2 = await tracking(
    makeRequest(`/api/public/orders/${order2.id}`),
    { params: Promise.resolve({ orderId: order2.id }) }
  );
  const track2Data = await jsonBody<{ order: { items: { name: string; quantity: number }[] } }>(track2);
  assert.equal(track2Data.order.items[0].name, 'Fish Taco');
  assert.equal(track2Data.order.items[0].quantity, 2);
});
