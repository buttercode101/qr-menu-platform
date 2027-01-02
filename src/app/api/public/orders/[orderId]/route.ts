import { NextRequest, NextResponse } from 'next/server';
import { get, getAll, syncDatabase } from '@/lib/db';

// GET /api/public/orders/[orderId] — guest-facing order tracking.
// Uses the unguessable order UUID and exposes only the order progress and line
// summary — never customer contact details, table/room, or free-text notes
// (which may contain personal information).
//
// Tracking lifecycle: available while the order is open, and for 24 hours
// after it reaches COMPLETED or CANCELLED. After that the endpoint returns 410.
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
      total_amount: number;
      created_at: string;
      updated_at: string;
      tracking_expired: number;
      restaurant_name: string;
      restaurant_slug: string;
      currency: string | null;
    }>(
      `SELECT o.id, o.order_number, o.status, o.order_type, o.total_amount,
              o.created_at, o.updated_at,
              CASE
                WHEN o.status IN ('COMPLETED', 'CANCELLED')
                  AND o.updated_at < datetime('now', '-24 hours')
                THEN 1 ELSE 0
              END AS tracking_expired,
              r.name AS restaurant_name, r.slug AS restaurant_slug, r.currency
       FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
       WHERE o.id = ?`,
      [orderId]
    );
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    if (order.tracking_expired) {
      return NextResponse.json(
        { error: 'This order is no longer available for tracking.', code: 'TRACKING_EXPIRED' },
        { status: 410 }
      );
    }

    const items = getAll<{
      item_id: string | null;
      name: string | null;
      quantity: number;
      unit_price: number;
    }>(
      `SELECT oi.item_id,
              COALESCE(NULLIF(oi.item_name, ''), i.name) AS name,
              oi.quantity, oi.unit_price
       FROM order_items oi LEFT JOIN items i ON i.id = oi.item_id
       WHERE oi.order_id = ?
       ORDER BY oi.rowid ASC`,
      [orderId]
    );

    return NextResponse.json({
      order: {
        id: order.id,
        order_number: order.order_number,
        status: order.status,
        order_type: order.order_type,
        total_amount: order.total_amount,
        created_at: order.created_at,
        updated_at: order.updated_at,
        restaurant: {
          name: order.restaurant_name,
          slug: order.restaurant_slug,
          currency: order.currency || 'USD',
        },
        items: items.map(i => ({
          item_id: i.item_id,
          name: i.name || 'Dish',
          quantity: i.quantity,
          unit_price: i.unit_price,
          line_total: i.unit_price * i.quantity,
        })),
      },
    });
  } catch (error) {
    console.error('Error tracking order:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
