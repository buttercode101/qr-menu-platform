import { NextRequest, NextResponse } from 'next/server';
import { get, run, getAll, persistDatabase, syncDatabase } from '@/lib/db';

// GET /api/orders - return all orders (dev mode)
export async function GET(request: NextRequest) {
  await syncDatabase();
  try {
    const result = run(
      `SELECT * FROM orders ORDER BY created_at DESC`,
      []
    );
    
    // Parse rows into objects
    const rows = result as any[];
    return NextResponse.json({ orders: rows });
  } catch (error) {
    console.error('Error fetching orders:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

// POST /api/orders - create a new order
export async function POST(request: NextRequest) {
  await syncDatabase();
  try {
    const body = await request.json();
    const { restaurant_id, order_type, table_number, room_number, customer_name, customer_phone, customer_email, notes, items } = body;
    
    if (!restaurant_id || !items || items.length === 0) {
      return NextResponse.json({ error: 'Invalid order data' }, { status: 400 });
    }
    
    const orderId = crypto.randomUUID();
    const orderNumber = Math.floor(Math.random() * 90000) + 10000;
    
    const result = run(
      `INSERT INTO orders (id, restaurant_id, order_number, status, order_type, table_number, room_number, customer_name, customer_phone, customer_email, notes, total_amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        orderId,
        restaurant_id,
        orderNumber,
        'PENDING',
        order_type || 'pickup',
        table_number || '',
        room_number || '',
        customer_name || '',
        customer_phone || '',
        customer_email || '',
        notes || '',
      ]
    );
    
    for (const item of items) {
      run(
        `INSERT INTO order_items (id, order_id, item_id, quantity, unit_price, notes) VALUES (?, ?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), orderId, item.item_id, item.quantity || 1, item.unit_price || item.price || 0, item.notes || '']
      );
    }
    
    const total = getAll<{ total: number }>(
      `SELECT COALESCE(SUM(quantity * unit_price), 0) as total FROM order_items WHERE order_id = ?`,
      [orderId]
    )[0]?.total || 0;
    
    run(`UPDATE orders SET total_amount = ? WHERE id = ?`, [total, orderId]);
    
    await persistDatabase();
    return NextResponse.json({ 
      id: orderId, 
      order_number: orderNumber, 
      status: 'PENDING', 
      total_amount: total 
    });
  } catch (error) {
    console.error('Error creating order:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}