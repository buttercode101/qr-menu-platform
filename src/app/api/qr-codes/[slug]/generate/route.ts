import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { get, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden } from '@/lib/ownership';
import { ApiError, errorResponse } from '@/lib/api-error';
import { enforceRateLimit } from '@/lib/rate-limit';

// POST /api/qr-codes/[slug]/generate
// Generates a QR code image for the given content and stores a record
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'qr:generate', 20, 60_000);
  if (limited) return limited;
  try {
    const { slug } = await params;
    const body = await request.json().catch(() => ({}));
    const { mode, target_url } = body;

    const restaurant = get<{ id: string; name: string; user_id: string | null; owner_key: string | null }>(
      'SELECT id, name, user_id, owner_key FROM restaurants WHERE slug = ?',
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
    const cleanMode = typeof mode === 'string' && mode.trim() ? mode.trim().slice(0, 40) : 'unified';

    // Generate QR code as data URL
    const qrDataUrl = await QRCode.toDataURL(targetUrl, {
      width: 512,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    });

    const id = await mutateDatabase(() => {
      const row = get<{ id: string; user_id: string | null; owner_key: string | null }>(
        'SELECT id, user_id, owner_key FROM restaurants WHERE slug = ?',
        [slug]
      );
      if (!row) throw new ApiError(404, 'Restaurant not found');
      if (!canManageRestaurant(request, row)) {
        throw new ApiError(403, 'You do not have access to this restaurant. Try opening it from the dashboard.');
      }
      const qrId = crypto.randomUUID();
      run(
        `INSERT INTO qr_codes (id, restaurant_id, mode, target_url, fg_color, bg_color, created_at, updated_at) 
         VALUES (?, ?, ?, ?, '#000000', '#ffffff', datetime('now'), datetime('now'))`,
        [qrId, row.id, cleanMode, targetUrl.slice(0, 800)]
      );
      return qrId;
    });

    return NextResponse.json({
      id,
      mode: cleanMode,
      target_url: targetUrl,
      qr_url: qrDataUrl,
    });
  } catch (error) {
    return errorResponse(error, 'Generate QR code error');
  }
}
