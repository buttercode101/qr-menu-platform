import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { setupTestDb } from './helpers';
import { orderFingerprint } from '../src/lib/order-fingerprint';

const ctx = setupTestDb('migrations');
after(() => ctx.cleanup());

test('legacy snapshot migration preserves order history and hardens ownership/numbering', async () => {
  const old = new Database(process.env.DB_PATH!);
  old.pragma('foreign_keys = ON');

  // Schema as shipped before the Jan 2027 remediation: order_items cascaded
  // deletes with NOT NULL item_id, client tokens had no payload fingerprint,
  // order numbers were random, and claimed restaurants could keep an owner_key.
  old.exec(`
    CREATE TABLE restaurants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      description TEXT,
      address TEXT,
      city TEXT,
      state TEXT,
      zip TEXT,
      phone TEXT,
      user_id TEXT NOT NULL DEFAULT '',
      email TEXT,
      website TEXT,
      logo_url TEXT,
      hero_image_url TEXT,
      currency TEXT DEFAULT 'USD',
      languages TEXT DEFAULT 'en',
      primary_language TEXT DEFAULT 'en',
      google_review_url TEXT,
      owner_key TEXT,
      accepting_orders INTEGER DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE menus (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      is_published BOOLEAN DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
    );
    CREATE TABLE categories (
      id TEXT PRIMARY KEY,
      menu_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (menu_id) REFERENCES menus (id) ON DELETE CASCADE
    );
    CREATE TABLE items (
      id TEXT PRIMARY KEY,
      menu_id TEXT NOT NULL,
      category_id TEXT,
      name TEXT NOT NULL,
      description TEXT,
      price REAL NOT NULL,
      photo_url TEXT,
      is_available BOOLEAN DEFAULT 1,
      is_featured BOOLEAN DEFAULT 0,
      allergens TEXT,
      dietary_tags TEXT,
      translations TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (menu_id) REFERENCES menus (id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL
    );
    CREATE TABLE orders (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      order_number INTEGER NOT NULL,
      status TEXT DEFAULT 'PENDING',
      order_type TEXT DEFAULT 'pickup',
      table_number TEXT,
      room_number TEXT,
      customer_name TEXT,
      customer_phone TEXT,
      customer_email TEXT,
      notes TEXT,
      total_amount REAL DEFAULT 0,
      client_token TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
    );
    CREATE TABLE order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      quantity INTEGER DEFAULT 1,
      unit_price REAL NOT NULL,
      notes TEXT,
      FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
      FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE CASCADE
    );
  `);

  old.exec(`
    INSERT INTO restaurants (id, name, slug, user_id, owner_key)
    VALUES
      ('r-claimed', 'Claimed Cafe', 'claimed-cafe', 'user-1', 'legacy-claimed-key-123456'),
      ('r-guest', 'Guest Grill', 'guest-grill', '', 'legacy-guest-key-123456');
    INSERT INTO menus (id, restaurant_id, title) VALUES ('m-1', 'r-claimed', 'Main Menu');
    INSERT INTO items (id, menu_id, name, price) VALUES ('i-1', 'm-1', 'Legacy Burger', 10.5);
    INSERT INTO orders (
      id, restaurant_id, order_number, order_type, table_number, customer_name,
      notes, total_amount, client_token, created_at
    ) VALUES
      ('o-1', 'r-claimed', 10001, 'pickup', NULL, 'Legacy Customer', 'Old notes', 10.5, 'legacy-token-1', '2026-01-01 10:00:00'),
      ('o-2', 'r-claimed', 10001, 'dine_in', '4', NULL, NULL, 21, NULL, '2026-01-01 11:00:00'),
      ('o-3', 'r-claimed', 10005, 'delivery', NULL, NULL, NULL, 10.5, NULL, '2026-01-01 12:00:00');
    INSERT INTO order_items (id, order_id, item_id, quantity, unit_price, notes) VALUES
      ('oi-1', 'o-1', 'i-1', 1, 10.5, 'No onion'),
      ('oi-2', 'o-2', 'i-1', 2, 10.5, NULL),
      ('oi-3', 'o-3', 'i-1', 1, 10.5, NULL);
  `);
  old.close();

  const { initDatabase, get, getAll, run } = await import('../src/lib/db');
  initDatabase();

  // The claimed restaurant loses its legacy guest key; the unclaimed guest
  // keeps its key so recovery still works.
  assert.equal(
    get<{ owner_key: string | null }>('SELECT owner_key FROM restaurants WHERE id = ?', ['r-claimed'])
      ?.owner_key,
    null
  );
  assert.equal(
    get<{ owner_key: string | null }>('SELECT owner_key FROM restaurants WHERE id = ?', ['r-guest'])
      ?.owner_key,
    'legacy-guest-key-123456'
  );

  // Duplicate order numbers are repaired and then enforced by a unique index.
  const numbers = getAll<{ id: string; order_number: number }>(
    'SELECT id, order_number FROM orders WHERE restaurant_id = ? ORDER BY created_at ASC',
    ['r-claimed']
  );
  assert.deepEqual(
    numbers.map(o => o.order_number),
    [10001, 10006, 10005]
  );
  assert.throws(
    () =>
      run(
        `INSERT INTO orders (id, restaurant_id, order_number) VALUES ('o-duplicate', 'r-claimed', 10001)`
      ),
    /UNIQUE constraint failed/
  );

  // Order lines snapshot the dish name and use ON DELETE SET NULL.
  const foreignKeys = getAll<{ table: string; from: string; on_delete: string }>(
    'PRAGMA foreign_key_list(order_items)'
  );
  const itemFk = foreignKeys.find(fk => fk.table === 'items');
  assert.equal(itemFk?.on_delete, 'SET NULL');

  const line = get<{ item_id: string | null; item_name: string; notes: string | null }>(
    "SELECT item_id, item_name, notes FROM order_items WHERE id = 'oi-1'"
  );
  assert.equal(line?.item_id, 'i-1');
  assert.equal(line?.item_name, 'Legacy Burger');
  assert.equal(line?.notes, 'No onion');

  // Existing idempotency tokens get a fingerprint matching their stored payload.
  const legacyOrder = get<{
    client_token: string;
    client_fingerprint: string | null;
    restaurant_id: string;
    order_type: string;
    table_number: string | null;
    room_number: string | null;
    customer_name: string | null;
    customer_phone: string | null;
    customer_email: string | null;
    notes: string | null;
  }>('SELECT * FROM orders WHERE id = ?', ['o-1'])!;
  assert.equal(
    legacyOrder.client_fingerprint,
    orderFingerprint({
      restaurant_id: legacyOrder.restaurant_id,
      order_type: legacyOrder.order_type,
      table_number: legacyOrder.table_number,
      room_number: legacyOrder.room_number,
      customer_name: legacyOrder.customer_name,
      customer_phone: legacyOrder.customer_phone,
      customer_email: legacyOrder.customer_email,
      notes: legacyOrder.notes,
      items: [{ item_id: 'i-1', quantity: 1, notes: 'No onion' }],
    })
  );

  // Deleting the dish now clears the foreign key instead of erasing the line.
  run('DELETE FROM items WHERE id = ?', ['i-1']);
  const historical = get<{ item_id: string | null; item_name: string; unit_price: number }>(
    "SELECT item_id, item_name, unit_price FROM order_items WHERE id = 'oi-1'"
  );
  assert.equal(historical?.item_id, null);
  assert.equal(historical?.item_name, 'Legacy Burger');
  assert.equal(historical?.unit_price, 10.5);
});
