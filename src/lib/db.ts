import Database from 'better-sqlite3';
import { join } from 'path';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'fs';
import { get as blobGet, put as blobPut } from '@vercel/blob';

const IS_VERCEL = !!process.env.VERCEL;
const IS_BUILD = process.env.NEXT_PHASE === 'phase-production-build';
const DB_PATH = process.env.DB_PATH || (IS_VERCEL ? '/tmp/qr-menu.db' : join(process.cwd(), 'dev.db'));
const BLOB_PATHNAME = 'qr-menu/dev.db';

function blobStoreEnabled(): boolean {
  if (IS_BUILD) return false;
  // On Vercel the Blob store is wired through BLOB_STORE_ID (OIDC) or a RW token.
  // Outside Vercel, only use Blob when an explicit read-write token is provided.
  return !!(process.env.BLOB_READ_WRITE_TOKEN || (process.env.BLOB_STORE_ID && IS_VERCEL));
}

function blobAuth(): { token: string } | { storeId: string } {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (token) return { token };
  return { storeId: process.env.BLOB_STORE_ID || '' };
}

function replaceLocalDb(buffer: Buffer) {
  const tmp = `${DB_PATH}.sync-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, buffer);
  renameSync(tmp, DB_PATH);
}

// Pull the latest DB snapshot from Vercel Blob. Safe to call at the start of every API request:
// if the snapshot matches the local file nothing is written, otherwise the local file is replaced.
let syncInFlight: Promise<void> | null = null;
let lastSyncedEtag: string | null = null;

export async function syncDatabase(): Promise<void> {
  if (!blobStoreEnabled()) return;
  if (syncInFlight) {
    await syncInFlight;
    return;
  }
  syncInFlight = (async () => {
    try {
      const res = await blobGet(BLOB_PATHNAME, {
        access: 'private',
        useCache: false,
        ...(lastSyncedEtag && existsSync(DB_PATH) ? { ifNoneMatch: lastSyncedEtag } : {}),
        ...blobAuth(),
      });
      if (!res) return;
      if (res.statusCode === 304 || !res.stream) return;
      if (res.blob?.etag) lastSyncedEtag = res.blob.etag;
      const reader = res.stream.getReader();
      const chunks: Uint8Array[] = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(Buffer.from(value));
      }
      if (chunks.length === 0) return;
      const buffer = Buffer.concat(chunks);
      if (buffer.length === 0) return;

      let isSame = false;
      try {
        isSame = existsSync(DB_PATH) && readFileSync(DB_PATH).equals(buffer);
      } catch {
        isSame = false;
      }
      if (!isSame) replaceLocalDb(buffer);
    } catch (err) {
      // No snapshot yet (first run) or auth/network hiccup — continue with the local DB.
      const message = (err as Error)?.message || String(err);
      if (!/not found|404/i.test(message)) {
        console.error('syncDatabase failed:', message);
      }
    }
  })();
  try {
    await syncInFlight;
  } finally {
    syncInFlight = null;
  }
}

// Hydrate on cold start as early as possible (serverless only)
await syncDatabase();

let persistChain: Promise<void> = Promise.resolve();

export async function persistDatabase(): Promise<void> {
  if (!blobStoreEnabled()) return;
  persistChain = persistChain.then(async () => {
    try {
      if (!existsSync(DB_PATH)) return;
      const data = readFileSync(DB_PATH);
      await blobPut(BLOB_PATHNAME, data, {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'application/octet-stream',
        cacheControlMaxAge: 60,
        ...blobAuth(),
      });
      lastSyncedEtag = null;
    } catch (err) {
      console.error('Failed to persist database snapshot:', (err as Error)?.message || err);
    }
  });
  return persistChain;
}

function getDb() {
  return new Database(DB_PATH);
}

function initDb(db: Database.Database) {
  // Users table
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT,
      password_hash TEXT,
      image_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // Restaurants table
  db.exec(`
    CREATE TABLE IF NOT EXISTS restaurants (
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
    )
  `);

  // Menus table
  db.exec(`
    CREATE TABLE IF NOT EXISTS menus (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      is_published BOOLEAN DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
    )
  `);

  // Categories table
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      menu_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (menu_id) REFERENCES menus (id) ON DELETE CASCADE
    )
  `);

  // Items table
  db.exec(`
    CREATE TABLE IF NOT EXISTS items (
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
    )
  `);

  // Orders table
  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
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
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
    )
  `);

  // Order items table
  db.exec(`
    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      quantity INTEGER DEFAULT 1,
      unit_price REAL NOT NULL,
      notes TEXT,
      FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
      FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE CASCADE
    )
  `);

  // QR Codes table
  db.exec(`
    CREATE TABLE IF NOT EXISTS qr_codes (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      label TEXT,
      target_url TEXT NOT NULL,
      fg_color TEXT DEFAULT '#000000',
      bg_color TEXT DEFAULT '#FFFFFF',
      logo_url TEXT,
      scans INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE,
      UNIQUE (restaurant_id, mode, label)
    )
  `);

  // Analytics events table
  db.exec(`
    CREATE TABLE IF NOT EXISTS analytics_events (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      type TEXT NOT NULL,
      data TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
    )
  `);

  // Sessions table
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // Reviews table
  db.exec(`
    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      rating INTEGER DEFAULT 5,
      comment TEXT,
      user_email TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
    )
  `);

  // Table-side service requests (call waiter / request bill)
  db.exec(`
    CREATE TABLE IF NOT EXISTS service_requests (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      type TEXT NOT NULL,
      table_number TEXT,
      note TEXT,
      status TEXT DEFAULT 'OPEN',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
    )
  `);

  // Lightweight migrations for existing databases
  try {
    db.exec(`ALTER TABLE restaurants ADD COLUMN owner_key TEXT`);
  } catch {
    // column already exists
  }
  try {
    db.exec(`ALTER TABLE restaurants ADD COLUMN accepting_orders INTEGER DEFAULT 1`);
  } catch {
    // column already exists
  }
  try {
    db.exec(`ALTER TABLE restaurants ADD COLUMN template TEXT DEFAULT 'glass'`);
  } catch {
    // column already exists
  }

  // Indexes for the queries that run on every request
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created ON orders (restaurant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);
    CREATE INDEX IF NOT EXISTS idx_items_menu ON items (menu_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_categories_menu ON categories (menu_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_qr_restaurant ON qr_codes (restaurant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_analytics_restaurant ON analytics_events (restaurant_id, type, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_service_requests_restaurant ON service_requests (restaurant_id, status, created_at DESC);
  `);
}

// Initialize database on first use
let initialized = false;
function ensureInit() {
  if (!initialized) {
    const db = getDb();
    initDb(db);
    db.close();
    initialized = true;
    console.log('Database initialized successfully');
  }
}

// Initialize database (public API)
export function initDatabase() {
  ensureInit();
}

type QueryParams = unknown[];

// Helper functions
export function run(query: string, params: QueryParams = []): Database.RunResult {
  ensureInit();
  const db = getDb();
  try {
    return db.prepare(query).run(...params);
  } finally {
    db.close();
  }
}

export function get<T>(query: string, params: QueryParams = []): T | undefined {
  ensureInit();
  const db = getDb();
  try {
    return db.prepare(query).get(...params) as T | undefined;
  } finally {
    db.close();
  }
}

export function getAll<T>(query: string, params: QueryParams = []): T[] {
  ensureInit();
  const db = getDb();
  try {
    return db.prepare(query).all(...params) as T[];
  } finally {
    db.close();
  }
}

// Helper to get a user by email
export function getUserByEmail(email: string) {
  return get<{ id: string; email: string; name: string | null; password_hash: string | null; image_url: string | null; created_at: string; updated_at: string }>(
    'SELECT * FROM users WHERE email = ?',
    [email]
  );
}

// Helper to create a user
export function createUser(data: {
  email: string;
  name?: string;
  password_hash: string;
  image_url?: string;
}) {
  const id = crypto.randomUUID();
  return run(
    `INSERT INTO users (id, email, name, password_hash, image_url) VALUES (?, ?, ?, ?, ?)`,
    [id, data.email, data.name, data.password_hash, data.image_url]
  );
}

// Helper to update a user
export function updateUser(id: string, data: Record<string, unknown>) {
  const fields = Object.keys(data)
    .filter(key => key !== 'id')
    .map(key => `${key} = ?`)
    .join(', ');
  const values = Object.values(data);
  return run(`UPDATE users SET ${fields}, updated_at = datetime('now') WHERE id = ?`, [...values, id]);
}

// Helper to get a restaurant by slug
export function getRestaurantBySlug(slug: string) {
  return get<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    zip: string | null;
    phone: string | null;
    user_id: string;
    email: string | null;
    website: string | null;
    logo_url: string | null;
    hero_image_url: string | null;
    currency: string;
    languages: string;
    primary_language: string;
    google_review_url: string | null;
    created_at: string;
    updated_at: string;
  }>(
    'SELECT * FROM restaurants WHERE slug = ?',
    [slug]
  );
}

// Helper to create a restaurant
export function createRestaurant(data: {
  name: string;
  slug: string;
  description?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone?: string;
  email?: string;
  website?: string;
  logo_url?: string;
  hero_image_url?: string;
  currency?: string;
  languages?: string;
  primary_language?: string;
  google_review_url?: string | null;
  user_id?: string;
}) {
  return run(
    `INSERT INTO restaurants (
      id, name, slug, description, address, city, state, zip, phone, email, website, logo_url, hero_image_url, currency, languages, primary_language, google_review_url, user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      data.name,
      data.slug,
      data.description,
      data.address,
      data.city,
      data.state,
      data.zip,
      data.phone,
      data.email,
      data.website,
      data.logo_url,
      data.hero_image_url,
      data.currency || 'USD',
      data.languages || 'en',
      data.primary_language || 'en',
      data.google_review_url,
      data.user_id || ''
    ]
  );
}

// Helper to get all restaurants
export function getAllRestaurants() {
  return getAll<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    zip: string | null;
    phone: string | null;
    user_id: string;
    email: string | null;
    website: string | null;
    logo_url: string | null;
    hero_image_url: string | null;
    currency: string;
    languages: string;
    primary_language: string;
    google_review_url: string | null;
    created_at: string;
    updated_at: string;
  }>(
    'SELECT * FROM restaurants ORDER BY name'
  );
}

// Helper to get a menu by ID
export function getMenuById(menuId: string) {
  return get<{
    id: string;
    restaurant_id: string;
    title: string;
    description: string | null;
    is_published: boolean;
    created_at: string;
    updated_at: string;
  }>(
    'SELECT * FROM menus WHERE id = ?',
    [menuId]
  );
}

// Helper to create a menu
export function createMenu(data: {
  restaurant_id: string;
  title: string;
  description: string | null;
  is_published: boolean;
}) {
  return run(
    `INSERT INTO menus (id, restaurant_id, title, description, is_published) VALUES (?, ?, ?, ?, ?)`,
    [crypto.randomUUID(), data.restaurant_id, data.title, data.description, data.is_published]
  );
}

// Helper to update a menu
export function updateMenu(menuId: string, data: Record<string, unknown>) {
  const fields = Object.keys(data)
    .filter(key => key !== 'id')
    .map(key => `${key} = ?`)
    .join(', ');
  const values = Object.values(data);
  return run(`UPDATE menus SET ${fields}, updated_at = datetime('now') WHERE id = ?`, [...values, menuId]);
}

// Helper to create a category
export function createCategory(data: {
  menu_id: string;
  name: string;
  description?: string;
  sort_order?: number;
}) {
  return run(
    `INSERT INTO categories (id, menu_id, name, description, sort_order) VALUES (?, ?, ?, ?, ?)`,
    [crypto.randomUUID(), data.menu_id, data.name, data.description, data.sort_order || 0]
  );
}

// Helper to update a category
export function updateCategory(categoryId: string, data: Record<string, unknown>) {
  const fields = Object.keys(data)
    .filter(key => key !== 'id')
    .map(key => `${key} = ?`)
    .join(', ');
  const values = Object.values(data);
  return run(`UPDATE categories SET ${fields}, updated_at = datetime('now') WHERE id = ?`, [...values, categoryId]);
}

// Helper to get categories for a menu
export function getCategories(menuId: string) {
  return getAll<{
    id: string;
    menu_id: string;
    name: string;
    description: string | null;
    sort_order: number;
    created_at: string;
    updated_at: string;
  }>(
    'SELECT * FROM categories WHERE menu_id = ? ORDER BY sort_order',
    [menuId]
  );
}

// Helper to create an item
export function createItem(data: {
  menu_id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price: number;
  photo_url?: string;
  is_available?: boolean;
  is_featured?: boolean;
  allergens?: string;
  dietary_tags?: string;
  translations?: string;
  sort_order?: number;
}) {
  return run(
    `INSERT INTO items (
      id, menu_id, category_id, name, description, price, photo_url, is_available, is_featured, 
      allergens, dietary_tags, translations, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      data.menu_id,
      data.category_id,
      data.name,
      data.description,
      data.price,
      data.photo_url,
      data.is_available || true,
      data.is_featured || false,
      data.allergens,
      data.dietary_tags,
      data.translations,
      data.sort_order || 0
    ]
  );
}

// Helper to update an item
export function updateItem(itemId: string, data: Record<string, unknown>) {
  const fields = Object.keys(data)
    .filter(key => key !== 'id')
    .map(key => `${key} = ?`)
    .join(', ');
  const values = Object.values(data);
  return run(`UPDATE items SET ${fields}, updated_at = datetime('now') WHERE id = ?`, [...values, itemId]);
}

// Helper to create an order
export function createOrder(data: {
  id: string;
  restaurant_id: string;
  order_number: number;
  status?: string;
  order_type?: string;
  table_number?: string;
  room_number?: string;
  customer_name?: string;
  customer_phone?: string;
  customer_email?: string;
  notes?: string;
}) {
  return run(
    `INSERT INTO orders (
      id, restaurant_id, order_number, status, order_type, table_number, room_number, 
      customer_name, customer_phone, customer_email, notes, total_amount
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [
      data.id,
      data.restaurant_id,
      data.order_number,
      data.status || 'PENDING',
      data.order_type || 'pickup',
      data.table_number,
      data.room_number,
      data.customer_name,
      data.customer_phone,
      data.customer_email,
      data.notes,
      0
    ]
  );
}

// Helper to add an order item
export function addOrderItem(data: {
  order_id: string;
  item_id: string;
  quantity: number;
  unit_price: number;
  notes?: string;
}) {
  return run(
    `INSERT INTO order_items (id, order_id, item_id, quantity, unit_price, notes) VALUES (?, ?, ?, ?, ?, ?)`,
    [crypto.randomUUID(), data.order_id, data.item_id, data.quantity, data.unit_price, data.notes]
  );
}

// Helper to update an order
export function updateOrder(data: {
  id: string;
  status?: string;
  table_number?: string;
  room_number?: string;
  customer_name?: string;
  customer_phone?: string;
  customer_email?: string;
  notes?: string;
  total_amount?: number;
}) {
  const fields = [];
  const values = [];

  if (data.status !== undefined) {
    fields.push('status = ?');
    values.push(data.status);
  }
  if (data.table_number !== undefined) {
    fields.push('table_number = ?');
    values.push(data.table_number);
  }
  if (data.room_number !== undefined) {
    fields.push('room_number = ?');
    values.push(data.room_number);
  }
  if (data.customer_name !== undefined) {
    fields.push('customer_name = ?');
    values.push(data.customer_name);
  }
  if (data.customer_phone !== undefined) {
    fields.push('customer_phone = ?');
    values.push(data.customer_phone);
  }
  if (data.customer_email !== undefined) {
    fields.push('customer_email = ?');
    values.push(data.customer_email);
  }
  if (data.notes !== undefined) {
    fields.push('notes = ?');
    values.push(data.notes);
  }
  if (data.total_amount !== undefined) {
    fields.push('total_amount = ?');
    values.push(data.total_amount);
  }

  if (fields.length > 0) {
    fields.push('updated_at = datetime(\'now\')');
    values.push(data.id);
    return run(`UPDATE orders SET ${fields.join(', ')} WHERE id = ?`, [...values, data.id]);
  }
  return null;
}

// Helper to get orders for a restaurant
export function getOrdersForRestaurant(restaurantId: string) {
  return getAll<{
    id: string;
    restaurant_id: string;
    order_number: number;
    status: string;
    order_type: string;
    table_number: string | null;
    room_number: string | null;
    customer_name: string | null;
    customer_phone: string | null;
    customer_email: string | null;
    notes: string | null;
    total_amount: number;
    created_at: string;
    updated_at: string;
  }>(
    'SELECT * FROM orders WHERE restaurant_id = ? ORDER BY created_at DESC',
    [restaurantId]
  );
}

// Helper to get orders for a user (by email)
export function getOrdersByUser(userId: string) {
  return getAll<{
    id: string;
    restaurant_id: string;
    order_number: number;
    status: string;
    order_type: string;
    table_number: string | null;
    room_number: string | null;
    customer_name: string | null;
    customer_phone: string | null;
    customer_email: string | null;
    notes: string | null;
    total_amount: number;
    created_at: string;
    updated_at: string;
  }>(
    'SELECT * FROM orders WHERE restaurant_id IN (SELECT id FROM restaurants WHERE user_id = ?) ORDER BY created_at DESC',
    [userId]
  );
}