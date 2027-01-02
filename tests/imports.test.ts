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
    duplicates_count: number;
    duplicates_skipped: { name: string }[];
  }>(second);
  assert.equal(secondData.items_created, 1);
  assert.equal(secondData.duplicates_count, 1);
  assert.equal(secondData.duplicates_skipped[0].name, 'crispy   calamari');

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
  assert.equal((await jsonBody<{ items_created: number }>(force)).items_created, 1);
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
