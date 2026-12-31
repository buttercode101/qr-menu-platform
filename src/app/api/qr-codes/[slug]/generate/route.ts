import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { get, run, persistDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden } from '@/lib/ownership';

// POST /api/qr-codes/[slug]/generate
// Generates a QR code image for the given content and stores a record
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  try {
    const { slug } = await params;
    const { mode, target_url } = await request.json();

    const restaurant = get<{ id: string; name: string; user_id: string | null; owner_key: string | null }>(
      'SELECT id, name, user_id, owner_key FROM restaurants WHERE slug = ?',
      [slug]
    );
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    if (!canManageRestaurant(request, restaurant)) return forbidden();

    if (!target_url) {
      return NextResponse.json({ error: 'target_url is required' }, { status: 400 });
    }

    // Generate QR code as data URL
    const qrDataUrl = await QRCode.toDataURL(target_url, {
      width: 512,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    });

    const id = crypto.randomUUID();
    run(
      `INSERT INTO qr_codes (id, restaurant_id, mode, target_url, fg_color, bg_color, created_at, updated_at) 
       VALUES (?, ?, ?, ?, '#000000', '#ffffff', datetime('now'), datetime('now'))`,
      [id, restaurant.id, mode || 'unified', target_url]
    );

    await persistDatabase();
    return NextResponse.json({
      id,
      mode: mode || 'unified',
      target_url,
      qr_url: qrDataUrl,
    });
  } catch (error) {
    console.error('Error generating QR code:', error);
    return NextResponse.json({ error: 'Failed to generate QR code' }, { status: 500 });
  }
}