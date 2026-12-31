import { NextRequest, NextResponse } from 'next/server';
import { get, getAll, run, persistDatabase, syncDatabase } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ restaurantSlug: string }> }
) {
  await syncDatabase();
  try {
    const { restaurantSlug } = await params;
    const restaurant = get<{ id: string }>('SELECT id FROM restaurants WHERE slug = ?', [restaurantSlug]);
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    
    const orders = getAll(
      `SELECT o.*, 
        (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) as item_count
       FROM orders o WHERE o.restaurant_id = ? ORDER BY o.created_at DESC`,
      [restaurant.id]
    );
    
    return NextResponse.json({ orders });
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
    
    // Insert order
    const result = run(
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
    
    // Get the actual rowid
    const rowid = (result as any).lastInsertRowid;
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
    
    const restaurant = get<{ id: string }>('SELECT id FROM restaurants WHERE slug = ?', [restaurantSlug]);
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    
    const { order_id, status } = body;
    if (!order_id) {
      return NextResponse.json({ error: 'order_id required' }, { status: 400 });
    }
    
    run('UPDATE orders SET status = ? WHERE id = ?', [status, order_id]);
    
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