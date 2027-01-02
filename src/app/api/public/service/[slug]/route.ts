import { NextRequest, NextResponse } from 'next/server';
import { get, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { enforceRateLimit } from '@/lib/rate-limit';
import { serviceRequestSchema } from '@/lib/validation';
import { ApiError, errorResponse } from '@/lib/api-error';

// POST /api/public/service/[slug] — guest asks for a waiter or the bill from their table.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'service', 20, 60_000);
  if (limited) return limited;

  try {
    const { slug } = await params;
    const body = await request.json().catch(() => null);
    const parsed = serviceRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request type' }, { status: 400 });
    }
    const type = parsed.data.type;
    const tableNumber =
      parsed.data.table_number !== undefined &&
      parsed.data.table_number !== null &&
      String(parsed.data.table_number).trim()
        ? String(parsed.data.table_number).trim().slice(0, 20)
        : null;
    const note =
      typeof parsed.data.note === 'string' && parsed.data.note.trim()
        ? parsed.data.note.trim().slice(0, 200)
        : null;

    const result = await mutateDatabase(() => {
      const restaurant = get<{ id: string }>('SELECT id FROM restaurants WHERE slug = ?', [slug]);
      if (!restaurant) throw new ApiError(404, 'Restaurant not found');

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
        return { request: existing, duplicate: true };
      }

      const id = crypto.randomUUID();
      run(
        `INSERT INTO service_requests (id, restaurant_id, type, table_number, note, status)
         VALUES (?, ?, ?, ?, ?, 'OPEN')`,
        [id, restaurant.id, type, tableNumber, note]
      );
      run(
        `INSERT INTO analytics_events (id, restaurant_id, type, data) VALUES (?, ?, 'service_request', ?)`,
        [crypto.randomUUID(), restaurant.id, JSON.stringify({ id, type, table_number: tableNumber })]
      );

      return {
        request: {
          id,
          type,
          table_number: tableNumber,
          status: 'OPEN',
          created_at: new Date().toISOString(),
        },
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, 'Create service request error');
  }
}
