import Database from 'better-sqlite3';
import { join } from 'path';
import { existsSync, readFileSync, writeFileSync, renameSync, rmSync } from 'fs';
import { AsyncLocalStorage } from 'node:async_hooks';
import { get as blobGet, head as blobHead, put as blobPut } from '@vercel/blob';
import { orderFingerprint } from './order-fingerprint';

const IS_VERCEL = !!process.env.VERCEL;
const IS_BUILD = process.env.NEXT_PHASE === 'phase-production-build';
const DB_PATH = process.env.DB_PATH || (IS_VERCEL ? '/tmp/qr-menu.db' : join(process.cwd(), 'dev.db'));
const BLOB_PATHNAME = 'qr-menu/dev.db';

/** Thrown when a committed mutation could not be written to durable storage. */
export class DatabasePersistenceError extends Error {
  cause?: unknown;
  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = 'DatabasePersistenceError';
    this.cause = cause;
  }
}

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

let initialized = false;

function replaceLocalDb(buffer: Buffer) {
  const tmp = `${DB_PATH}.sync-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, buffer);
  renameSync(tmp, DB_PATH);
  // The snapshot may predate new schema migrations; re-run initDb before use.
  initialized = false;
}

function resetLocalDb() {
  try {
    rmSync(DB_PATH, { force: true });
  } catch {
    // best effort
  }
  initialized = false;
}

// ── Serialized / transactional persistence ───────────────────────────────────
// Every mutation runs inside a single SQLite transaction. When Blob storage is
// enabled, the snapshot write is guarded by the ETag we read (ifMatch). If
// another instance wrote in the meantime, we re-sync, re-run the mutation on
// the latest snapshot, and retry — so concurrent writes are merged instead of
// silently overwriting each other. Persistence failures are thrown to callers.

let currentEtag: string | null = null;
let opChain: Promise<void> = Promise.resolve();

function withExclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = opChain.then(fn, fn);
  opChain = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

// Authoritative ETag from the Blob metadata API (the same API used by put()).
// The download response's ETag header can be missing/different for private blobs,
// so we never use it for conditional writes.
async function remoteEtag(): Promise<string | null> {
  try {
    const meta = await blobHead(BLOB_PATHNAME, blobAuth());
    return meta.etag || null;
  } catch (err) {
    // @vercel/blob's BlobNotFoundError does not set `name` (it stays "Error"),
    // so identify it by its constructor name instead of swallowing all errors.
    const e = err as { constructor?: { name?: string }; message?: string };
    const kind = e?.constructor?.name || '';
    const message = e?.message || String(err);
    if (
      kind === 'BlobNotFoundError' ||
      /requested blob does not exist|not found|404/i.test(message)
    ) {
      return null;
    }
    throw err;
  }
}

async function downloadSnapshot(): Promise<Buffer | null> {
  const res = await blobGet(BLOB_PATHNAME, {
    access: 'private',
    useCache: false,
    ...blobAuth(),
  });
  if (!res || !res.stream) return null;
  const reader = res.stream.getReader();
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(Buffer.from(value));
  }
  if (chunks.length === 0) return null;
  return Buffer.concat(chunks);
}

async function syncFromBlob(): Promise<void> {
  if (!blobStoreEnabled()) return;

  // Compare metadata ETags first: if our local snapshot is already current,
  // we avoid downloading the database entirely.
  for (let attempt = 0; attempt < 3; attempt++) {
    const etag = await remoteEtag();
    if (etag === null) {
      currentEtag = null;
      return;
    }
    if (currentEtag === etag && existsSync(DB_PATH)) return;

    const buffer = await downloadSnapshot();
    if (!buffer || buffer.length === 0) {
      currentEtag = null;
      return;
    }

    // Guard against a write landing while we were downloading: confirm the
    // metadata ETag still matches before adopting the downloaded snapshot.
    const verifiedEtag = await remoteEtag();
    if (verifiedEtag !== etag) continue;

    let isSame = false;
    try {
      isSame = existsSync(DB_PATH) && readFileSync(DB_PATH).equals(buffer);
    } catch {
      isSame = false;
    }
    if (!isSame) replaceLocalDb(buffer);
    currentEtag = etag;
    return;
  }
  throw new Error('Database snapshot kept changing while syncing. Please try again.');
}

let initialSyncPromise: Promise<void> | null = null;

function ensureInitialSync(): Promise<void> {
  if (!blobStoreEnabled()) return Promise.resolve();
  if (!initialSyncPromise) {
    initialSyncPromise = withExclusive(async () => {
      try {
        await syncFromBlob();
      } catch (err) {
        console.error('Initial database sync failed:', (err as Error)?.message || err);
      }
    });
  }
  return initialSyncPromise;
}

/**
 * Pull the latest DB snapshot from Vercel Blob. Safe to call at the start of
 * every API request. Serialized with mutations so it never replaces the local
 * file while a mutation is in flight.
 */
export async function syncDatabase(): Promise<void> {
  if (!blobStoreEnabled()) return;
  await ensureInitialSync();
  await withExclusive(async () => {
    try {
      await syncFromBlob();
    } catch (err) {
      // Reads may fall back to the local copy on a transient network error;
      // writes always require a fresh snapshot (see mutateDatabase).
      console.error('syncDatabase failed:', (err as Error)?.message || err);
    }
  });
}

function isPreconditionFailure(err: unknown): boolean {
  const e = err as { name?: string; message?: string; status?: number; statusCode?: number };
  const text = `${e?.name || ''} ${e?.message || ''}`.toLowerCase();
  const status = e?.status ?? e?.statusCode;
  return (
    status === 409 ||
    status === 412 ||
    text.includes('precondition') ||
    text.includes('if-match') ||
    text.includes('if_match') ||
    text.includes('already exists') ||
    text.includes('conflict')
  );
}

const txStorage = new AsyncLocalStorage<Database.Database>();

function runTransaction<T>(fn: () => T): T {
  ensureInit();
  const db = new Database(DB_PATH);
  db.pragma('busy_timeout = 5000');
  db.pragma('foreign_keys = ON');
  try {
    db.exec('BEGIN IMMEDIATE');
    const result = txStorage.run(db, fn);
    if (result && typeof (result as { then?: unknown }).then === 'function') {
      throw new Error('mutateDatabase callback must be synchronous');
    }
    db.exec('COMMIT');
    return result as T;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // transaction already closed
    }
    throw err;
  } finally {
    db.close();
  }
}

/**
 * Run a synchronous database mutation atomically and durably.
 *
 * - `fn` runs inside a SQLite transaction using the normal `get`/`getAll`/`run`
 *   helpers (they automatically bind to the transaction connection).
 * - With Blob storage enabled, the write is conditional on the ETag of the
 *   snapshot read beforehand. On a concurrent-write conflict the mutation is
 *   re-run on the latest snapshot (bounded retries).
 * - A persistence failure throws `DatabasePersistenceError` and reverts the
 *   local snapshot so callers never report success for unpersisted data.
 *
 * `fn` must be synchronous and free of external side effects (it may run more
 * than once if a concurrent write must be retried).
 */
export async function mutateDatabase<T>(fn: () => T): Promise<T> {
  if (txStorage.getStore()) {
    throw new Error('mutateDatabase cannot be nested');
  }
  if (blobStoreEnabled()) await ensureInitialSync();
  return withExclusive(async () => {
    if (!blobStoreEnabled()) {
      return runTransaction(fn);
    }

    const maxAttempts = 6;
    let lastError: unknown = null;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await syncFromBlob();
      const expectedEtag = currentEtag;
      const result = runTransaction(fn);

      const data = readFileSync(DB_PATH);
      try {
        const putResult = await blobPut(BLOB_PATHNAME, data, {
          access: 'private',
          addRandomSuffix: false,
          allowOverwrite: expectedEtag !== null,
          ...(expectedEtag !== null ? { ifMatch: expectedEtag } : {}),
          contentType: 'application/octet-stream',
          cacheControlMaxAge: 60,
          ...blobAuth(),
        });
        currentEtag = putResult.etag || null;
        return result;
      } catch (err) {
        lastError = err;
        resetLocalDb();
        currentEtag = null;
        if (isPreconditionFailure(err) && attempt < maxAttempts - 1) {
          continue;
        }
        console.error('Failed to persist database snapshot:', (err as Error)?.message || err);
        throw new DatabasePersistenceError('Could not save changes right now. Please try again.', err);
      }
    }
    throw new DatabasePersistenceError('Could not save changes after multiple attempts. Please try again.', lastError);
  });
}

function withDb<T>(fn: (db: Database.Database) => T): T {
  const ambient = txStorage.getStore();
  if (ambient) return fn(ambient);
  ensureInit();
  const db = new Database(DB_PATH);
  try {
    db.pragma('foreign_keys = ON');
    return fn(db);
  } finally {
    db.close();
  }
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
      claimed_at TEXT,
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
      client_token TEXT,
      client_fingerprint TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
    )
  `);

  // Order items table. Order lines keep a snapshot of the dish name, price and
  // notes; deleting a dish only clears item_id (ON DELETE SET NULL) so past
  // kitchen tickets and revenue records remain intact.
  db.exec(`
    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      item_id TEXT,
      item_name TEXT,
      quantity INTEGER DEFAULT 1,
      unit_price REAL NOT NULL,
      notes TEXT,
      FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
      FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE SET NULL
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
    db.exec(`ALTER TABLE restaurants ADD COLUMN claimed_at TEXT`);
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
  try {
    db.exec(`ALTER TABLE orders ADD COLUMN client_token TEXT`);
  } catch {
    // column already exists
  }
  try {
    db.exec(`ALTER TABLE orders ADD COLUMN client_fingerprint TEXT`);
  } catch {
    // column already exists
  }

  // Order-item schema migration: older databases used item_id NOT NULL with
  // ON DELETE CASCADE, which erased historical lines when a dish was removed.
  const orderItemColumns = db.prepare('PRAGMA table_info(order_items)').all() as { name: string }[];
  if (!orderItemColumns.some(c => c.name === 'item_name')) {
    db.pragma('foreign_keys = OFF');
    db.exec(`
      CREATE TABLE order_items_migrated (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        item_id TEXT,
        item_name TEXT,
        quantity INTEGER DEFAULT 1,
        unit_price REAL NOT NULL,
        notes TEXT,
        FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
        FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE SET NULL
      )
    `);
    db.exec(`
      INSERT INTO order_items_migrated (id, order_id, item_id, item_name, quantity, unit_price, notes)
      SELECT oi.id, oi.order_id, oi.item_id, COALESCE(i.name, ''), oi.quantity, oi.unit_price, oi.notes
      FROM order_items oi
      LEFT JOIN items i ON i.id = oi.item_id
    `);
    db.exec('DROP TABLE order_items');
    db.exec('ALTER TABLE order_items_migrated RENAME TO order_items');
    db.pragma('foreign_keys = ON');
  }

  // Ownership lifecycle: an account-owned restaurant must never keep a live
  // guest recovery key. Revoke legacy keys left behind by older versions.
  db.exec(`
    UPDATE restaurants
    SET owner_key = NULL
    WHERE user_id IS NOT NULL AND user_id != '' AND owner_key IS NOT NULL
  `);

  // Backfill payload fingerprints for idempotency tokens created before this
  // column existed, so retries still verify the original payload.
  const missingFingerprints = db
    .prepare('SELECT * FROM orders WHERE client_token IS NOT NULL AND client_fingerprint IS NULL')
    .all() as {
      id: string;
      restaurant_id: string;
      order_type: string | null;
      table_number: string | null;
      room_number: string | null;
      customer_name: string | null;
      customer_phone: string | null;
      customer_email: string | null;
      notes: string | null;
    }[];
  for (const order of missingFingerprints) {
    const lines = db
      .prepare('SELECT item_id, quantity, notes FROM order_items WHERE order_id = ?')
      .all(order.id) as { item_id: string | null; quantity: number; notes: string | null }[];
    const fingerprint = orderFingerprint({
      restaurant_id: order.restaurant_id,
      order_type: order.order_type,
      table_number: order.table_number,
      room_number: order.room_number,
      customer_name: order.customer_name,
      customer_phone: order.customer_phone,
      customer_email: order.customer_email,
      notes: order.notes,
      items: lines
        .filter(line => !!line.item_id)
        .map(line => ({ item_id: line.item_id as string, quantity: line.quantity, notes: line.notes })),
    });
    db.prepare('UPDATE orders SET client_fingerprint = ? WHERE id = ?').run(fingerprint, order.id);
  }

  // Repair any pre-existing duplicate order numbers (from the old random
  // generator) before adding the restaurant-scoped uniqueness constraint.
  const duplicateNumbers = db
    .prepare(
      `SELECT restaurant_id, order_number
       FROM orders
       GROUP BY restaurant_id, order_number
       HAVING COUNT(*) > 1`
    )
    .all() as { restaurant_id: string; order_number: number }[];
  for (const dup of duplicateNumbers) {
    const rows = db
      .prepare(
        `SELECT id FROM orders
         WHERE restaurant_id = ? AND order_number = ?
         ORDER BY created_at ASC, rowid ASC`
      )
      .all(dup.restaurant_id, dup.order_number) as { id: string }[];
    let next = (
      db
        .prepare('SELECT COALESCE(MAX(order_number), 9999) AS m FROM orders WHERE restaurant_id = ?')
        .get(dup.restaurant_id) as { m: number }
    ).m + 1;
    for (const row of rows.slice(1)) {
      db.prepare('UPDATE orders SET order_number = ? WHERE id = ?').run(next, row.id);
      next++;
    }
  }

  // Persisted rate-limit buckets (shared across serverless instances via the DB snapshot)
  db.exec(`
    CREATE TABLE IF NOT EXISTS rate_limit_hits (
      scope TEXT NOT NULL,
      bucket_key TEXT NOT NULL,
      hits INTEGER NOT NULL DEFAULT 0,
      reset_at INTEGER NOT NULL,
      PRIMARY KEY (scope, bucket_key)
    )
  `);

  // Indexes for the queries that run on every request
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created ON orders (restaurant_id, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_client_token ON orders (restaurant_id, client_token) WHERE client_token IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_restaurant_number ON orders (restaurant_id, order_number);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);
    CREATE INDEX IF NOT EXISTS idx_items_menu ON items (menu_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_categories_menu ON categories (menu_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_qr_restaurant ON qr_codes (restaurant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_analytics_restaurant ON analytics_events (restaurant_id, type, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_service_requests_restaurant ON service_requests (restaurant_id, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);
    CREATE INDEX IF NOT EXISTS idx_restaurants_owner_key ON restaurants (owner_key);
    CREATE INDEX IF NOT EXISTS idx_restaurants_user ON restaurants (user_id);
    CREATE INDEX IF NOT EXISTS idx_menus_restaurant ON menus (restaurant_id, is_published);
  `);
}

// Initialize database on first use
function ensureInit() {
  if (!initialized) {
    const db = new Database(DB_PATH);
    try {
      db.pragma('foreign_keys = ON');
      initDb(db);
    } finally {
      db.close();
    }
    initialized = true;
  }
}

// Initialize database (public API)
export function initDatabase() {
  ensureInit();
}

type QueryParams = unknown[];

// Helper functions. Inside mutateDatabase() these bind to the transaction
// connection; otherwise each call opens and closes a short-lived connection.
export function run(query: string, params: QueryParams = []): Database.RunResult {
  return withDb(db => db.prepare(query).run(...params));
}

export function get<T>(query: string, params: QueryParams = []): T | undefined {
  return withDb(db => db.prepare(query).get(...params) as T | undefined);
}

export function getAll<T>(query: string, params: QueryParams = []): T[] {
  return withDb(db => db.prepare(query).all(...params) as T[]);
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
  item_id: string | null;
  item_name?: string | null;
  quantity: number;
  unit_price: number;
  notes?: string;
}) {
  return run(
    `INSERT INTO order_items (id, order_id, item_id, item_name, quantity, unit_price, notes) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      data.order_id,
      data.item_id,
      data.item_name ?? null,
      data.quantity,
      data.unit_price,
      data.notes
    ]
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