import { NextRequest, NextResponse } from 'next/server';
import { get, getAll, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden } from '@/lib/ownership';
import { ApiError, errorResponse } from '@/lib/api-error';

type OrderRow = {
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
  item_count?: number;
};

type OrderLine = {
  item_id: string | null;
  name: string;
  quantity: number;
  unit_price: number;
  notes: string | null;
};

type ServiceRequestRow = {
  id: string;
  type: string;
  table_number: string | null;
  note: string | null;
  status: string;
  created_at: string;
  resolved_at: string | null;
};

// GET /api/orders/[restaurantSlug] — kitchen/order dashboard feed (owner only).
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ restaurantSlug: string }> }
) {
  await syncDatabase();
  try {
    const { restaurantSlug } = await params;
    const restaurant = get<{ id: string; user_id: string | null; owner_key: string | null }>(
      'SELECT id, user_id, owner_key FROM restaurants WHERE slug = ?',
      [restaurantSlug]
    );
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    if (!canManageRestaurant(request, restaurant)) return forbidden();

    const rows = getAll<OrderRow>(
      `SELECT o.*, 
        (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) as item_count
       FROM orders o WHERE o.restaurant_id = ? ORDER BY o.created_at DESC, o.rowid DESC`,
      [restaurant.id]
    );

    // Attach line items so the kitchen can see exactly what was ordered.
    // item_name is the snapshot captured at checkout; it survives dish deletion.
    const lineItems = getAll<{ order_id: string; item_id: string | null; name: string | null; quantity: number; unit_price: number; notes: string | null }>(
      `SELECT oi.order_id, oi.item_id,
              COALESCE(NULLIF(oi.item_name, ''), i.name) AS name,
              oi.quantity, oi.unit_price, oi.notes
       FROM order_items oi
       LEFT JOIN items i ON i.id = oi.item_id
       WHERE oi.order_id IN (SELECT id FROM orders WHERE restaurant_id = ?)
       ORDER BY oi.rowid ASC`,
      [restaurant.id]
    );
    const byOrder = new Map<string, OrderLine[]>();
    for (const line of lineItems) {
      const list = byOrder.get(line.order_id) || [];
      list.push({
        item_id: line.item_id,
        name: line.name || 'Removed item',
        quantity: line.quantity,
        unit_price: line.unit_price,
        notes: line.notes || null,
      });
      byOrder.set(line.order_id, list);
    }
    const orders = rows.map(o => ({ ...o, items: byOrder.get(o.id) || [] }));

    // Table-side service requests: open ones first, then a short recent history.
    const requests = getAll<ServiceRequestRow>(
      `SELECT id, type, table_number, note, status, created_at, resolved_at
       FROM service_requests
       WHERE restaurant_id = ?
       ORDER BY CASE WHEN status = 'OPEN' THEN 0 ELSE 1 END, created_at DESC
       LIMIT 30`,
      [restaurant.id]
    );

    return NextResponse.json({ orders, requests });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

// POST /api/orders/[restaurantSlug] — retired.
// Customer ordering lives at POST /api/orders (server-side price resolution,
// publication checks, rate limiting, transactional creation and idempotency).
export async function POST() {
  return NextResponse.json(
    { error: 'This ordering endpoint has been retired. Please refresh the menu and order again.' },
    { status: 410 }
  );
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ restaurantSlug: string }> }
) {
  await syncDatabase();
  try {
    const { restaurantSlug } = await params;
    const body = await request.json().catch(() => ({}));

    const result = await mutateDatabase(() => {
      const restaurant = get<{ id: string; user_id: string | null; owner_key: string | null }>(
        'SELECT id, user_id, owner_key FROM restaurants WHERE slug = ?',
        [restaurantSlug]
      );
      if (!restaurant) throw new ApiError(404, 'Restaurant not found');
      if (!canManageRestaurant(request, restaurant)) {
        throw new ApiError(403, 'You do not have access to this restaurant. Try opening it from the dashboard.');
      }

      // Resolve a table-side service request (call waiter / bill).
      if (body.request_id) {
        const row = get<{ id: string }>(
          'SELECT id FROM service_requests WHERE id = ? AND restaurant_id = ?',
          [String(body.request_id), restaurant.id]
        );
        if (!row) throw new ApiError(404, 'Request not found');
        run(
          `UPDATE service_requests SET status = 'RESOLVED', resolved_at = datetime('now')
           WHERE id = ? AND restaurant_id = ?`,
          [row.id, restaurant.id]
        );
        return { id: row.id, status: 'RESOLVED' };
      }

      const { order_id, status } = body;
      if (!order_id) throw new ApiError(400, 'order_id required');
      if (!['PENDING', 'PREPARING', 'COMPLETED', 'CANCELLED'].includes(status)) {
        throw new ApiError(400, 'Invalid order status');
      }

      const order = get<{ id: string }>(
        'SELECT id FROM orders WHERE id = ? AND restaurant_id = ?',
        [String(order_id), restaurant.id]
      );
      if (!order) throw new ApiError(404, 'Order not found');

      run(
        "UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ? AND restaurant_id = ?",
        [status, order_id, restaurant.id]
      );
      run(
        `INSERT INTO analytics_events (id, restaurant_id, type, data) VALUES (?, ?, 'order_status', ?)`,
        [crypto.randomUUID(), restaurant.id, JSON.stringify({ order_id, status })]
      );
      return { id: order_id, status };
    });

    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, 'Update order error');
  }
}
