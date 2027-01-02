import { NextRequest, NextResponse } from 'next/server';
import { get, getAll, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden } from '@/lib/ownership';
import { ApiError, errorResponse } from '@/lib/api-error';
import { enforceRateLimit } from '@/lib/rate-limit';

// GET /api/restaurants/[slug]/menus - owner menu list (includes unpublished drafts).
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

    const menus = getAll(
      'SELECT * FROM menus WHERE restaurant_id = ? ORDER BY created_at DESC',
      [restaurant.id]
    );
    return NextResponse.json({ menus });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'menus:write', 60, 60_000);
  if (limited) return limited;
  try {
    const { slug } = await params;
    const body = await request.json().catch(() => ({}));
    const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 100) : 'Menu';
    const description = typeof body.description === 'string' && body.description.trim()
      ? body.description.trim().slice(0, 300)
      : null;

    const menuId = await mutateDatabase(() => {
      const restaurant = get<{ id: string; user_id: string | null; owner_key: string | null }>(
        'SELECT id, user_id, owner_key FROM restaurants WHERE slug = ?',
        [slug]
      );
      if (!restaurant) throw new ApiError(404, 'Restaurant not found');
      if (!canManageRestaurant(request, restaurant)) throw new ApiError(403, 'You do not have access to this restaurant. Try opening it from the dashboard.');

      // Published by default; pass is_published: false to create a draft.
      const isPublished = body.is_published === false ? 0 : 1;
      const id = crypto.randomUUID();
      run(
        `INSERT INTO menus (id, restaurant_id, title, description, is_published) VALUES (?, ?, ?, ?, ?)`,
        [id, restaurant.id, title, description, isPublished]
      );
      return id;
    });

    return NextResponse.json({ id: menuId, title });
  } catch (error) {
    return errorResponse(error, 'Create menu error');
  }
}
