import { NextRequest, NextResponse } from 'next/server';
import { get, getAll, run, persistDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden } from '@/lib/ownership';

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
  item_id: string;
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
    const lineItems = getAll<{ order_id: string; item_id: string; name: string | null; quantity: number; unit_price: number; notes: string | null }>(
      `SELECT oi.order_id, oi.item_id, i.name, oi.quantity, oi.unit_price, oi.notes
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

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ restaurantSlug: string }> }
) {
  await syncDatabase();
  try {
    const { restaurantSlug } = await params;
    const body = await request.json();
    
    const restaurant = get<{ id: string }>('SELECT id FROM restaurants WHERE slug = ?', [restaurantSlug]);
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    
    const orderId = crypto.randomUUID();
    const orderNumber = Math.floor(Math.random() * 90000) + 10000;
    
    // Get the actual rowid
    const resultInfo = run(
      `INSERT INTO orders (restaurant_id, order_number, status, order_type, table_number, room_number, customer_name, customer_phone, customer_email, notes, total_amount) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        restaurant.id,
        orderNumber,
        'PENDING',
        body.order_type || 'pickup',
        body.table_number || null,
        body.room_number || null,
        body.customer_name || null,
        body.customer_phone || null,
        body.customer_email || null,
        body.notes || null,
      ]
    );
    
    const rowid = resultInfo.lastInsertRowid;
    const orderRowid = String(rowid || orderId);
    
    // Insert order items
    if (body.items && Array.isArray(body.items)) {
      for (const item of body.items) {
        run(
          `INSERT INTO order_items (order_id, item_id, quantity, unit_price, notes) VALUES (?, ?, ?, ?, ?)`,
          [orderRowid, item.item_id, item.quantity, item.unit_price, item.notes || '']
        );
      }
    }
    
    // Calculate total
    const totalResult = getAll<{ total: number }>(
      `SELECT COALESCE(SUM(quantity * unit_price), 0) as total FROM order_items WHERE order_id = ?`,
      [orderRowid]
    );
    const total = totalResult[0]?.total || 0;
    
    // Update order total
    if (total) {
      run('UPDATE orders SET total_amount = ? WHERE id = ?', [total, orderRowid]);
    }
    
    await persistDatabase();
    return NextResponse.json({ 
      id: orderRowid,
      order_number: orderNumber,
      status: 'PENDING',
      total_amount: total
    });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ restaurantSlug: string }> }
) {
  await syncDatabase();
  try {
    const { restaurantSlug } = await params;
    const body = await request.json();
    
    const restaurant = get<{ id: string; user_id: string | null; owner_key: string | null }>(
      'SELECT id, user_id, owner_key FROM restaurants WHERE slug = ?',
      [restaurantSlug]
    );
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    if (!canManageRestaurant(request, restaurant)) return forbidden();
    
    // Resolve a table-side service request (call waiter / bill).
    if (body.request_id) {
      const row = get<{ id: string }>(
        'SELECT id FROM service_requests WHERE id = ? AND restaurant_id = ?',
        [String(body.request_id), restaurant.id]
      );
      if (!row) {
        return NextResponse.json({ error: 'Request not found' }, { status: 404 });
      }
      run(
        `UPDATE service_requests SET status = 'RESOLVED', resolved_at = datetime('now')
         WHERE id = ? AND restaurant_id = ?`,
        [row.id, restaurant.id]
      );
      await persistDatabase();
      return NextResponse.json({ id: row.id, status: 'RESOLVED' });
    }

    const { order_id, status } = body;
    if (!order_id) {
      return NextResponse.json({ error: 'order_id required' }, { status: 400 });
    }
    if (!['PENDING', 'PREPARING', 'COMPLETED', 'CANCELLED'].includes(status)) {
      return NextResponse.json({ error: 'Invalid order status' }, { status: 400 });
    }
    
    run('UPDATE orders SET status = ? WHERE id = ? AND restaurant_id = ?', [status, order_id, restaurant.id]);
    
    // Record analytics
    run(
      `INSERT INTO analytics_events (restaurant_id, type, data) VALUES (?, 'order_status', ?)`,
      [restaurant.id, JSON.stringify({ order_id, status })]
    );
    
    await persistDatabase();
    return NextResponse.json({ id: order_id, status });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}