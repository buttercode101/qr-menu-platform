import { NextRequest, NextResponse } from 'next/server';
import { get, run, getAll, mutateDatabase, syncDatabase } from '@/lib/db';
import { verifySessionToken } from '@/lib/auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { orderCreateSchema } from '@/lib/validation';
import { ApiError, errorResponse } from '@/lib/api-error';
import {
  cleanOrderText,
  normalizeOrderQuantity,
  normalizeOrderType,
  orderFingerprint,
} from '@/lib/order-fingerprint';

// GET /api/orders - orders across the current owner's restaurants (session or guest cookie)
export async function GET(request: NextRequest) {
  await syncDatabase();
  try {
    const sessionToken = request.cookies.get('session_token')?.value;
    const ownerKey = request.cookies.get('owner_key')?.value;
    const user = sessionToken ? verifySessionToken(sessionToken) : null;

    let restaurantIds: string[] = [];
    if (user) {
      restaurantIds = getAll<{ id: string }>('SELECT id FROM restaurants WHERE user_id = ?', [user.id]).map(r => r.id);
    }
    if (restaurantIds.length === 0 && ownerKey) {
      restaurantIds = getAll<{ id: string }>(
        `SELECT id FROM restaurants
         WHERE owner_key = ? AND (user_id IS NULL OR user_id = '')`,
        [ownerKey]
      ).map(r => r.id);
    }
    if (restaurantIds.length === 0) {
      return NextResponse.json({ orders: [] });
    }

    const placeholders = restaurantIds.map(() => '?').join(',');
    const orders = getAll(
      `SELECT * FROM orders WHERE restaurant_id IN (${placeholders}) ORDER BY created_at DESC`,
      restaurantIds
    );
    return NextResponse.json({ orders });
  } catch (error) {
    console.error('Error fetching orders:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

function cleanClientToken(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const token = value.trim();
  return token.length >= 8 ? token.slice(0, 100) : null;
}

type ExistingOrder = {
  id: string;
  order_number: number;
  status: string;
  total_amount: number;
  client_fingerprint: string | null;
};

/**
 * Resolve a client token to an existing order. The token only refers to the
 * same order if the request payload matches the original fingerprint; reusing
 * it for a different cart/contact is rejected with 409.
 */
function resolveDuplicateOrder(restaurantId: string, clientToken: string, fingerprint: string) {
  const existing = get<ExistingOrder>(
    `SELECT id, order_number, status, total_amount, client_fingerprint
     FROM orders WHERE restaurant_id = ? AND client_token = ?`,
    [restaurantId, clientToken]
  );
  if (!existing) return null;
  if ((existing.client_fingerprint || '') !== fingerprint) {
    throw new ApiError(
      409,
      'This checkout token was already used for a different order. Please refresh the menu and try again.'
    );
  }
  return {
    id: existing.id,
    order_number: existing.order_number,
    status: existing.status,
    total_amount: existing.total_amount,
    duplicate: true,
  };
}

// POST /api/orders - create a new customer order.
// - Runs in a single transaction (order + items + analytics).
// - Resolves every price server-side from the restaurant's published menus.
// - Accepts a client_token for idempotent retries / double-submit protection
//   and verifies the payload fingerprint before returning an existing order.
export async function POST(request: NextRequest) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'orders', 25, 60_000);
  if (limited) return limited;

  let rawBody: unknown = null;
  try {
    rawBody = await request.json().catch(() => null);
    const parsed = orderCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid order data' }, { status: 400 });
    }
    const input = parsed.data;
    const fingerprint = orderFingerprint(input);

    const result = await mutateDatabase(() => {
      const restaurant = get<{ id: string; accepting_orders: number | null }>(
        'SELECT id, accepting_orders FROM restaurants WHERE id = ?',
        [input.restaurant_id]
      );
      if (!restaurant) throw new ApiError(404, 'Restaurant not found');

      const clientToken = cleanClientToken(input.client_token);

      // Idempotency: a retried submission with the same payload returns the
      // original order; the same token with a different payload is rejected.
      if (clientToken) {
        const existing = resolveDuplicateOrder(restaurant.id, clientToken, fingerprint);
        if (existing) return existing;
      }

      if (restaurant.accepting_orders === 0) {
        throw new ApiError(409, 'This restaurant is not accepting orders right now. Please try again shortly.');
      }

      // Resolve each line against the restaurant's real, published menu.
      const resolved: {
        item_id: string;
        item_name: string;
        quantity: number;
        unit_price: number;
        notes: string;
      }[] = [];
      for (const raw of input.items) {
        const quantity = normalizeOrderQuantity(raw.quantity);
        const menuItem = get<{ id: string; name: string; price: number; is_available: number }>(
          `SELECT i.id, i.name, i.price, i.is_available
           FROM items i JOIN menus m ON m.id = i.menu_id
           WHERE i.id = ? AND m.restaurant_id = ? AND COALESCE(m.is_published, 1) = 1`,
          [raw.item_id, restaurant.id]
        );
        if (!menuItem) {
          throw new ApiError(400, 'One of the dishes is no longer on the menu.');
        }
        if (menuItem.is_available === 0) {
          throw new ApiError(409, 'One of the dishes just sold out. Please refresh the menu.');
        }
        resolved.push({
          item_id: menuItem.id,
          item_name: menuItem.name,
          quantity,
          unit_price: Number(menuItem.price),
          notes: typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 200) : '',
        });
      }

      const orderType = normalizeOrderType(input.order_type);
      const orderId = crypto.randomUUID();

      // Restaurant-scoped sequential order number. Mutations are serialized
      // inside BEGIN IMMEDIATE and the unique index enforces the invariant.
      const nextNumber = get<{ next: number }>(
        'SELECT COALESCE(MAX(order_number), 9999) + 1 AS next FROM orders WHERE restaurant_id = ?',
        [restaurant.id]
      );
      const orderNumber = Number(nextNumber?.next || 10000);

      const total = Math.round(
        resolved.reduce((sum, item) => sum + item.quantity * item.unit_price, 0) * 100
      ) / 100;

      run(
        `INSERT INTO orders (id, restaurant_id, order_number, status, order_type, table_number, room_number, customer_name, customer_phone, customer_email, notes, total_amount, client_token, client_fingerprint)
         VALUES (?, ?, ?, 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          restaurant.id,
          orderNumber,
          orderType,
          cleanOrderText(input.table_number, 20),
          cleanOrderText(input.room_number, 20),
          cleanOrderText(input.customer_name, 80),
          cleanOrderText(input.customer_phone, 40),
          cleanOrderText(input.customer_email, 120),
          cleanOrderText(input.notes, 500),
          total,
          clientToken,
          clientToken ? fingerprint : null,
        ]
      );

      for (const item of resolved) {
        run(
          `INSERT INTO order_items (id, order_id, item_id, item_name, quantity, unit_price, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            orderId,
            item.item_id,
            item.item_name,
            item.quantity,
            item.unit_price,
            item.notes,
          ]
        );
      }

      run(
        `INSERT INTO analytics_events (id, restaurant_id, type, data) VALUES (?, ?, 'order_created', ?)`,
        [crypto.randomUUID(), restaurant.id, JSON.stringify({ order_id: orderId, order_number: orderNumber, total })]
      );

      return {
        id: orderId,
        order_number: orderNumber,
        status: 'PENDING',
        total_amount: total,
        duplicate: false,
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    // A concurrent duplicate submission can trip the unique idempotency index.
    // Resolve it to the order that won the race instead of surfacing a 500.
    if (
      /UNIQUE constraint failed: orders\.restaurant_id, orders\.client_token/i.test(
        (error as Error)?.message || ''
      )
    ) {
      const parsed = orderCreateSchema.safeParse(rawBody);
      const token = parsed.success ? cleanClientToken(parsed.data.client_token) : null;
      if (parsed.success && token) {
        const fingerprint = orderFingerprint(parsed.data);
        try {
          const existing = await mutateDatabase(
            () => resolveDuplicateOrder(parsed.data.restaurant_id, token, fingerprint) ?? null
          );
          if (existing) {
            return NextResponse.json(existing);
          }
        } catch (raceError) {
          return errorResponse(raceError, 'Create order error');
        }
      }
    }
    return errorResponse(error, 'Create order error');
  }
}
