import { NextRequest, NextResponse } from 'next/server';
import { get, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant } from '@/lib/ownership';
import { ApiError, errorResponse } from '@/lib/api-error';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string }> }
) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'categories:write', 60, 60_000);
  if (limited) return limited;
  try {
    const { menuId } = await params;
    const body = await request.json().catch(() => ({}));
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      return NextResponse.json({ error: 'Category name required' }, { status: 400 });
    }
    const description =
      typeof body.description === 'string' && body.description.trim()
        ? body.description.trim().slice(0, 300)
        : null;

    const id = await mutateDatabase(() => {
      const menu = get<{ id: string; restaurant_id: string }>(
        'SELECT id, restaurant_id FROM menus WHERE id = ?',
        [menuId]
      );
      if (!menu) throw new ApiError(404, 'Menu not found');
      if (!canManageRestaurant(request, getRestaurantOwner(menu.restaurant_id))) {
        throw new ApiError(403, 'You do not have access to this restaurant. Try opening it from the dashboard.');
      }

      const count = get<{ n: number }>('SELECT COUNT(*) AS n FROM categories WHERE menu_id = ?', [menuId]);
      if ((count?.n ?? 0) >= 100) {
        throw new ApiError(400, 'This menu already has the maximum number of categories.');
      }

      const categoryId = crypto.randomUUID();
      run(
        `INSERT INTO categories (id, menu_id, name, description) VALUES (?, ?, ?, ?)`,
        [categoryId, menuId, name.slice(0, 80), description]
      );
      return categoryId;
    });

    return NextResponse.json({ id, name: name.slice(0, 80) });
  } catch (error) {
    return errorResponse(error, 'Create category error');
  }
}

function getRestaurantOwner(restaurantId: string) {
  return get<{ id: string; user_id: string | null; owner_key: string | null }>(
    'SELECT id, user_id, owner_key FROM restaurants WHERE id = ?',
    [restaurantId]
  );
}
