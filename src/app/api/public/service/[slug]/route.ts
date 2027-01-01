import { NextRequest, NextResponse } from 'next/server';
import { get, run, persistDatabase, syncDatabase } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';

// POST /api/public/service/[slug] — guest asks for a waiter or the bill from their table.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  const limited = rateLimit(request, 'service', 20, 60_000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many requests — please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfter) } }
    );
  }
  try {
    const { slug } = await params;
    const body = await request.json().catch(() => ({}));
    const type = body?.type === 'bill' ? 'bill' : body?.type === 'waiter' ? 'waiter' : null;
    if (!type) {
      return NextResponse.json({ error: 'Invalid request type' }, { status: 400 });
    }

    const restaurant = get<{ id: string }>('SELECT id FROM restaurants WHERE slug = ?', [slug]);
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const tableNumber =
      typeof body?.table_number === 'string' && body.table_number.trim()
        ? body.table_number.trim().slice(0, 20)
        : null;
    const note =
      typeof body?.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 200) : null;

    // Collapse accidental double-taps: reuse an identical open request from the last 90 seconds.
    const existing = get<{ id: string; type: string; table_number: string | null; status: string; created_at: string }>(
      `SELECT id, type, table_number, status, created_at
       FROM service_requests
       WHERE restaurant_id = ? AND type = ? AND status = 'OPEN'
         AND COALESCE(table_number, '') = COALESCE(?, '')
         AND created_at >= datetime('now', '-90 seconds')
       ORDER BY created_at DESC LIMIT 1`,
      [restaurant.id, type, tableNumber]
    );
    if (existing) {
      return NextResponse.json({ request: existing, duplicate: true });
    }

    const id = crypto.randomUUID();
    run(
      `INSERT INTO service_requests (id, restaurant_id, type, table_number, note, status)
       VALUES (?, ?, ?, ?, ?, 'OPEN')`,
      [id, restaurant.id, type, tableNumber, note]
    );
    run(
      `INSERT INTO analytics_events (restaurant_id, type, data) VALUES (?, 'service_request', ?)`,
      [restaurant.id, JSON.stringify({ id, type, table_number: tableNumber })]
    );
    await persistDatabase();

    return NextResponse.json({
      request: {
        id,
        type,
        table_number: tableNumber,
        status: 'OPEN',
        created_at: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Error creating service request:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
