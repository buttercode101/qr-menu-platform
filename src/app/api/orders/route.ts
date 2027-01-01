import { NextRequest, NextResponse } from 'next/server';
import { get, run, getAll, persistDatabase, syncDatabase } from '@/lib/db';
import { verifySessionToken } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';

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

// POST /api/orders - create a new customer order. Prices are always resolved server-side.
export async function POST(request: NextRequest) {
  await syncDatabase();
  const limited = rateLimit(request, 'orders', 25, 60_000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many orders in a short time. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfter) } }
    );
  }
  try {
    const body = await request.json();
    const { restaurant_id, order_type, table_number, room_number, customer_name, customer_phone, customer_email, notes, items } = body;

    if (!restaurant_id || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Invalid order data' }, { status: 400 });
    }

    const restaurant = get<{ id: string; accepting_orders: number | null }>('SELECT id, accepting_orders FROM restaurants WHERE id = ?', [restaurant_id]);
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    if (restaurant.accepting_orders === 0) {
      return NextResponse.json({ error: 'This restaurant is not accepting orders right now. Please try again shortly.' }, { status: 409 });
    }

    // Resolve each line against the restaurant's real menu to prevent price tampering
    const resolved: { item_id: string; quantity: number; unit_price: number; notes: string }[] = [];
    for (const raw of items) {
      const quantity = Math.max(1, Math.min(99, Math.floor(Number(raw.quantity) || 0)));
      const menuItem = get<{ id: string; price: number; is_available: number }>(
        `SELECT i.id, i.price, i.is_available
         FROM items i JOIN menus m ON m.id = i.menu_id
         WHERE i.id = ? AND m.restaurant_id = ?`,
        [raw.item_id, restaurant_id]
      );
      if (!menuItem) {
        return NextResponse.json({ error: 'One of the dishes is no longer on the menu.' }, { status: 400 });
      }
      if (menuItem.is_available === 0) {
        return NextResponse.json({ error: 'One of the dishes just sold out. Please refresh the menu.' }, { status: 409 });
      }
      resolved.push({
        item_id: menuItem.id,
        quantity,
        unit_price: Number(menuItem.price),
        notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 200) : '',
      });
    }

    const allowedTypes = new Set(['dine_in', 'pickup', 'delivery']);
    const orderType = allowedTypes.has(order_type) ? order_type : 'pickup';
    const clean = (v: unknown, max = 120) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

    const orderId = crypto.randomUUID();
    const orderNumber = Math.floor(Math.random() * 90000) + 10000;

    run(
      `INSERT INTO orders (id, restaurant_id, order_number, status, order_type, table_number, room_number, customer_name, customer_phone, customer_email, notes, total_amount)
       VALUES (?, ?, ?, 'PENDING', ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        orderId,
        restaurant_id,
        orderNumber,
        orderType,
        clean(table_number, 20),
        clean(room_number, 20),
        clean(customer_name, 80),
        clean(customer_phone, 40),
        clean(customer_email, 120),
        clean(notes, 500),
      ]
    );

    for (const item of resolved) {
      run(
        `INSERT INTO order_items (id, order_id, item_id, quantity, unit_price, notes) VALUES (?, ?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), orderId, item.item_id, item.quantity, item.unit_price, item.notes]
      );
    }

    const total = resolved.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
    run(`UPDATE orders SET total_amount = ? WHERE id = ?`, [total, orderId]);

    run(
      `INSERT INTO analytics_events (restaurant_id, type, data) VALUES (?, 'order_created', ?)`,
      [restaurant_id, JSON.stringify({ order_id: orderId, order_number: orderNumber, total })]
    );

    await persistDatabase();
    return NextResponse.json({
      id: orderId,
      order_number: orderNumber,
      status: 'PENDING',
      total_amount: total,
    });
  } catch (error) {
    console.error('Error creating order:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
