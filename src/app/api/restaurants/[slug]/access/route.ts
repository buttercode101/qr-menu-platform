import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { get, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden } from '@/lib/ownership';
import { ApiError, errorResponse } from '@/lib/api-error';
import { enforceRateLimit } from '@/lib/rate-limit';

// GET /api/restaurants/[slug]/access — returns the guest recovery key to the owner only.
// This lets a guest-mode owner save a private link and restore access on another device
// (or after clearing cookies) without creating an account.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  try {
    const { slug } = await params;
    const row = get<{ id: string; owner_key: string | null; user_id: string | null; name: string }>(
      'SELECT id, owner_key, user_id, name FROM restaurants WHERE slug = ?',
      [slug]
    );
    if (!row) return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    if (!canManageRestaurant(request, row)) return forbidden();
    if (row.user_id || !row.owner_key) {
      return NextResponse.json({ error: 'This restaurant is tied to an account — sign in to manage it.' }, { status: 404 });
    }
    return NextResponse.json({ recovery_key: row.owner_key, restaurant_name: row.name, slug });
  } catch (error) {
    console.error('Error reading access key:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

// POST /api/restaurants/[slug]/access — rotate/revoke the guest recovery key.
// All guest restaurants sharing the old key are moved to the new key so the
// owner keeps access to their whole group while old links stop working.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'restaurants:rotate-key', 10, 60_000);
  if (limited) return limited;

  try {
    const { slug } = await params;
    const newKey = randomBytes(24).toString('hex');

    const rotated = await mutateDatabase(() => {
      const row = get<{ id: string; owner_key: string | null; user_id: string | null; name: string }>(
        'SELECT id, owner_key, user_id, name FROM restaurants WHERE slug = ?',
        [slug]
      );
      if (!row) throw new ApiError(404, 'Restaurant not found');
      if (!canManageRestaurant(request, row)) return forbidden();
      if (row.user_id || !row.owner_key) {
        throw new ApiError(404, 'This restaurant is tied to an account — sign in to manage it.');
      }
      run(
        `UPDATE restaurants SET owner_key = ?
         WHERE owner_key = ? AND (user_id IS NULL OR user_id = '')`,
        [newKey, row.owner_key]
      );
      return { recovery_key: newKey, restaurant_name: row.name, slug };
    });

    if (rotated instanceof NextResponse) return rotated;
    const response = NextResponse.json(rotated);
    response.cookies.set('owner_key', newKey, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 365 * 24 * 60 * 60,
      path: '/',
    });
    return response;
  } catch (error) {
    return errorResponse(error, 'Rotate recovery key error');
  }
}
