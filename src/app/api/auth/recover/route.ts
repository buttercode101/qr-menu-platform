// API route for recover
import { NextRequest, NextResponse } from 'next/server';
import { getAll, syncDatabase } from '@/lib/db';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function POST(request: NextRequest) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'auth:recover', 5, 60_000);
  if (limited) return limited;

  try {
    const body = await request.json().catch(() => ({}));
    const key = typeof body.key === 'string' ? body.key.trim() : '';

    if (!key || key.length < 16 || key.length > 100) {
      return NextResponse.json({ error: 'That recovery key doesn’t look right.' }, { status: 400 });
    }

    // Recovery keys only grant access to unclaimed guest restaurants. Once an
    // account claims a restaurant its guest key is revoked.
    const restaurants = getAll<{ slug: string; name: string }>(
      `SELECT slug, name FROM restaurants
       WHERE owner_key = ? AND (user_id IS NULL OR user_id = '')
       ORDER BY created_at DESC`,
      [key]
    );
    if (restaurants.length === 0) {
      return NextResponse.json({ error: 'No menus found for that key. Double-check the link and try again.' }, { status: 404 });
    }

    const response = NextResponse.json({ ok: true, restaurants });
    response.cookies.set('owner_key', key, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 365 * 24 * 60 * 60,
      path: '/',
    });
    return response;
  } catch (error) {
    console.error('Error recovering access:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
