import { NextRequest, NextResponse } from 'next/server';
import { get, getAll, run, persistDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden } from '@/lib/ownership';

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

// POST /api/qr-codes/[slug] - create a QR code record (metadata only, image generated client-side)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  try {
    const { slug } = await params;
    const { mode, label, target_url, fg_color, bg_color } = await request.json();

    const restaurant = get<{ id: string; user_id: string | null; owner_key: string | null }>(
      'SELECT id, user_id, owner_key FROM restaurants WHERE slug = ?',
      [slug]
    );
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    if (!canManageRestaurant(request, restaurant)) return forbidden();

    if (!target_url) {
      return NextResponse.json({ error: 'target_url is required' }, { status: 400 });
    }

    const id = crypto.randomUUID();
    run(
      `INSERT INTO qr_codes (id, restaurant_id, mode, label, target_url, fg_color, bg_color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      [id, restaurant.id, mode || 'unified', label || null, target_url, fg_color || '#000000', bg_color || '#ffffff']
    );

    await persistDatabase();
    return NextResponse.json({ id, mode: mode || 'unified', label, target_url });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}