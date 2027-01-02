import { NextRequest, NextResponse } from 'next/server';
import { get, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { enforceRateLimit } from '@/lib/rate-limit';
import { errorResponse } from '@/lib/api-error';

// POST /api/qr-codes/[slug]/scan — record a scan for a QR code (called by the customer menu).
// Accepts either a specific qr_id or a mode (attributes to the most recent QR in that mode).
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'qr:scan', 60, 60_000);
  if (limited) return limited;
  try {
    const { slug } = await params;
    const body = await request.json().catch(() => ({}));
    const qrId = typeof body.qr_id === 'string' ? body.qr_id.slice(0, 100) : '';
    const mode = typeof body.mode === 'string' ? body.mode.slice(0, 40) : '';

    const result = await mutateDatabase(() => {
      const restaurant = get<{ id: string }>('SELECT id FROM restaurants WHERE slug = ?', [slug]);
      if (!restaurant) return { notFound: true as const };

      let qr: { id: string; mode: string } | undefined;
      if (qrId) {
        qr = get<{ id: string; mode: string }>(
          'SELECT id, mode FROM qr_codes WHERE id = ? AND restaurant_id = ?',
          [qrId, restaurant.id]
        );
      } else if (mode) {
        qr = get<{ id: string; mode: string }>(
          'SELECT id, mode FROM qr_codes WHERE restaurant_id = ? AND mode = ? ORDER BY created_at DESC LIMIT 1',
          [restaurant.id, mode]
        );
      }
      if (!qr) return { ok: false as const, counted: false as const };

      run("UPDATE qr_codes SET scans = COALESCE(scans, 0) + 1, updated_at = datetime('now') WHERE id = ?", [qr.id]);
      run(
        `INSERT INTO analytics_events (id, restaurant_id, type, data) VALUES (?, ?, 'qr_scan', ?)`,
        [crypto.randomUUID(), restaurant.id, JSON.stringify({ qr_id: qr.id, mode: qr.mode })]
      );
      const updated = get<{ scans: number }>('SELECT scans FROM qr_codes WHERE id = ?', [qr.id]);
      return { ok: true as const, counted: true as const, scans: updated?.scans || 0 };
    });

    if ('notFound' in result) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, 'Record scan error');
  }
}
