import { NextRequest, NextResponse } from 'next/server';
import { get, run, getAll, mutateDatabase, syncDatabase } from '@/lib/db';
import { verifySessionToken } from '@/lib/auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { orderCreateSchema } from '@/lib/validation';
import { ApiError, errorResponse } from '@/lib/api-error';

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
      restaurantIds = getAll<{ id: string }>('SELECT id FROM restaurants WHERE owner_key = ?', [ownerKey]).map(r => r.id);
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

function cleanText(value: unknown, max = 120): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value).slice(0, max);
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

// POST /api/orders - create a new customer order.
// - Runs in a single transaction (order + items + analytics).
// - Resolves every price server-side from the restaurant's published menus.
// - Accepts a client_token for idempotent retries / double-submit protection.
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

    const result = await mutateDatabase(() => {
      const restaurant = get<{ id: string; accepting_orders: number | null }>(
        'SELECT id, accepting_orders FROM restaurants WHERE id = ?',
        [input.restaurant_id]
      );
      if (!restaurant) throw new ApiError(404, 'Restaurant not found');
      if (restaurant.accepting_orders === 0) {
        throw new ApiError(409, 'This restaurant is not accepting orders right now. Please try again shortly.');
      }

      const clientToken =
        typeof input.client_token === 'string' && input.client_token.trim().length >= 8
          ? input.client_token.trim().slice(0, 100)
          : null;

      // Idempotency: a retried submission returns the original order.
      if (clientToken) {
        const existing = get<{
          id: string;
          order_number: number;
          status: string;
          total_amount: number;
        }>(
          `SELECT id, order_number, status, total_amount FROM orders
           WHERE restaurant_id = ? AND client_token = ?`,
          [restaurant.id, clientToken]
        );
        if (existing) {
          return {
            id: existing.id,
            order_number: existing.order_number,
            status: existing.status,
            total_amount: existing.total_amount,
            duplicate: true,
          };
        }
      }

      // Resolve each line against the restaurant's real, published menu.
      const resolved: { item_id: string; quantity: number; unit_price: number; notes: string }[] = [];
      for (const raw of input.items) {
        const rawQty = Math.floor(Number(raw.quantity));
        const quantity = Number.isFinite(rawQty) ? Math.max(1, Math.min(99, rawQty)) : 1;
        const menuItem = get<{ id: string; price: number; is_available: number }>(
          `SELECT i.id, i.price, i.is_available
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
          quantity,
          unit_price: Number(menuItem.price),
          notes: typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 200) : '',
        });
      }

      const allowedTypes = new Set(['dine_in', 'pickup', 'delivery']);
      const orderType =
        input.order_type && allowedTypes.has(input.order_type) ? input.order_type : 'pickup';

      const orderId = crypto.randomUUID();
      let orderNumber = Math.floor(Math.random() * 90000) + 10000;
      for (let i = 0; i < 8; i++) {
        const clash = get<{ id: string }>(
          'SELECT id FROM orders WHERE restaurant_id = ? AND order_number = ?',
          [restaurant.id, orderNumber]
        );
        if (!clash) break;
        orderNumber = Math.floor(Math.random() * 90000) + 10000;
      }

      const total = Math.round(
        resolved.reduce((sum, item) => sum + item.quantity * item.unit_price, 0) * 100
      ) / 100;

      run(
        `INSERT INTO orders (id, restaurant_id, order_number, status, order_type, table_number, room_number, customer_name, customer_phone, customer_email, notes, total_amount, client_token)
         VALUES (?, ?, ?, 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          restaurant.id,
          orderNumber,
          orderType,
          cleanText(input.table_number, 20),
          cleanText(input.room_number, 20),
          cleanText(input.customer_name, 80),
          cleanText(input.customer_phone, 40),
          cleanText(input.customer_email, 120),
          cleanText(input.notes, 500),
          total,
          clientToken,
        ]
      );

      for (const item of resolved) {
        run(
          `INSERT INTO order_items (id, order_id, item_id, quantity, unit_price, notes) VALUES (?, ?, ?, ?, ?, ?)`,
          [crypto.randomUUID(), orderId, item.item_id, item.quantity, item.unit_price, item.notes]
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
      if (parsed.success && parsed.data.client_token) {
        try {
          const existing = await mutateDatabase(() =>
            get<{ id: string; order_number: number; status: string; total_amount: number }>(
              `SELECT id, order_number, status, total_amount FROM orders
               WHERE restaurant_id = ? AND client_token = ?`,
              [parsed.data.restaurant_id, parsed.data.client_token]
            )
          );
          if (existing) {
            return NextResponse.json({ ...existing, duplicate: true });
          }
        } catch {
          // fall through to the standard error response
        }
      }
    }
    return errorResponse(error, 'Create order error');
  }
}
