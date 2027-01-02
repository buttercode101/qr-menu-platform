import { NextRequest, NextResponse } from 'next/server';
import { get, getAll, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden } from '@/lib/ownership';
import { ApiError, errorResponse } from '@/lib/api-error';
import { enforceRateLimit } from '@/lib/rate-limit';

// GET /api/qr-codes/[slug] - list QR codes for a restaurant
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  try {
    const { slug } = await params;
    const restaurant = get<{ id: string; user_id: string | null; owner_key: string | null }>(
      'SELECT id, user_id, owner_key FROM restaurants WHERE slug = ?',
      [slug]
    );
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    if (!canManageRestaurant(request, restaurant)) return forbidden();

    const qrCodes = getAll(
      'SELECT id, restaurant_id, mode, label, target_url, scans, created_at FROM qr_codes WHERE restaurant_id = ? ORDER BY created_at DESC',
      [restaurant.id]
    );
    return NextResponse.json({ qr_codes: qrCodes });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

const QR_MODES = new Set(['unified', 'table', 'hotel', 'hotel_room', 'pickup', 'delivery']);

// POST /api/qr-codes/[slug] - create a QR code record (metadata only, image generated client-side)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'qr:create', 30, 60_000);
  if (limited) return limited;
  try {
    const { slug } = await params;
    const body = await request.json().catch(() => ({}));
    const { mode, label, target_url, fg_color, bg_color } = body;

    const restaurant = get<{ id: string; user_id: string | null; owner_key: string | null }>(
      'SELECT id, user_id, owner_key FROM restaurants WHERE slug = ?',
      [slug]
    );
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    if (!canManageRestaurant(request, restaurant)) return forbidden();

    if (typeof target_url !== 'string' || !target_url.trim()) {
      return NextResponse.json({ error: 'target_url is required' }, { status: 400 });
    }
    const targetUrl = target_url.trim();
    if (!/^https?:\/\//i.test(targetUrl) && !targetUrl.startsWith('/')) {
      return NextResponse.json({ error: 'target_url must be an http(s) URL or site path' }, { status: 400 });
    }
    const cleanMode = typeof mode === 'string' && QR_MODES.has(mode) ? mode : 'unified';
    const cleanLabel = typeof label === 'string' && label.trim() ? label.trim().slice(0, 80) : null;
    const colorRe = /^#[0-9a-fA-F]{6}$/;
    const fg = typeof fg_color === 'string' && colorRe.test(fg_color) ? fg_color : '#000000';
    const bg = typeof bg_color === 'string' && colorRe.test(bg_color) ? bg_color : '#ffffff';

    const id = await mutateDatabase(() => {
      const row = get<{ id: string; user_id: string | null; owner_key: string | null }>(
        'SELECT id, user_id, owner_key FROM restaurants WHERE slug = ?',
        [slug]
      );
      if (!row) throw new ApiError(404, 'Restaurant not found');
      if (!canManageRestaurant(request, row)) {
        throw new ApiError(403, 'You do not have access to this restaurant. Try opening it from the dashboard.');
      }
      const dup = cleanLabel
        ? get<{ id: string }>(
            'SELECT id FROM qr_codes WHERE restaurant_id = ? AND mode = ? AND label = ?',
            [row.id, cleanMode, cleanLabel]
          )
        : undefined;
      if (dup) throw new ApiError(409, 'A QR code with that name already exists for this mode.');

      const qrId = crypto.randomUUID();
      run(
        `INSERT INTO qr_codes (id, restaurant_id, mode, label, target_url, fg_color, bg_color, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
        [qrId, row.id, cleanMode, cleanLabel, targetUrl.slice(0, 800), fg, bg]
      );
      return qrId;
    });

    return NextResponse.json({ id, mode: cleanMode, label: cleanLabel, target_url: targetUrl });
  } catch (error) {
    return errorResponse(error, 'Create QR code error');
  }
}
