import { NextRequest, NextResponse } from 'next/server';
import { get, getAll, syncDatabase } from '@/lib/db';

// GET /api/public/orders/[orderId] — guest-facing order tracking.
// Uses the unguessable order UUID; exposes only what the guest needs to see.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  await syncDatabase();
  try {
    const { orderId } = await params;
    const order = get<{
      id: string;
      order_number: number;
      status: string;
      order_type: string;
      table_number: string | null;
      room_number: string | null;
      customer_name: string | null;
      notes: string | null;
      total_amount: number;
      created_at: string;
      updated_at: string;
      restaurant_name: string;
      restaurant_slug: string;
      currency: string | null;
    }>(
      `SELECT o.id, o.order_number, o.status, o.order_type, o.table_number, o.room_number,
              o.customer_name, o.notes, o.total_amount, o.created_at, o.updated_at,
              r.name AS restaurant_name, r.slug AS restaurant_slug, r.currency
       FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
       WHERE o.id = ?`,
      [orderId]
    );
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const items = getAll<{ item_id: string; name: string | null; quantity: number; unit_price: number; notes: string | null }>(
      `SELECT oi.item_id, i.name, oi.quantity, oi.unit_price, oi.notes
       FROM order_items oi LEFT JOIN items i ON i.id = oi.item_id
       WHERE oi.order_id = ?`,
      [orderId]
    );

    return NextResponse.json({
      order: {
        id: order.id,
        order_number: order.order_number,
        status: order.status,
        order_type: order.order_type,
        table_number: order.table_number,
        room_number: order.room_number,
        customer_name: order.customer_name,
        notes: order.notes,
        total_amount: order.total_amount,
        created_at: order.created_at,
        updated_at: order.updated_at,
        restaurant: {
          name: order.restaurant_name,
          slug: order.restaurant_slug,
          currency: order.currency || 'USD',
        },
        items: items.map(i => ({ ...i, name: i.name || 'Dish', line_total: i.unit_price * i.quantity })),
      },
    });
  } catch (error) {
    console.error('Error tracking order:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
