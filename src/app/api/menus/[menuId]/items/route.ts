import { NextRequest, NextResponse } from 'next/server';
import { get, run, getAll, mutateDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, getRestaurantByMenuId } from '@/lib/ownership';
import { sanitizeTranslations } from '@/lib/translations';
import { ApiError, errorResponse } from '@/lib/api-error';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string }> }
) {
  await syncDatabase();
  try {
    const { menuId } = await params;
    if (!canManageRestaurant(request, getRestaurantByMenuId(menuId))) {
      return NextResponse.json(
        { error: 'You do not have access to this restaurant. Try opening it from the dashboard.' },
        { status: 403 }
      );
    }
    const items = getAll('SELECT * FROM items WHERE menu_id = ? ORDER BY sort_order, created_at', [menuId]);
    return NextResponse.json({ items });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string }> }
) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'items:create', 120, 60_000);
  if (limited) return limited;
  try {
    const { menuId } = await params;
    const body = await request.json().catch(() => ({}));
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const { description, price, category_id, allergens, dietary_tags, is_available, is_featured, photo_url, translations } = body;

    if (!name || price === undefined || price === null || price === '') {
      return NextResponse.json({ error: 'Name and price required' }, { status: 400 });
    }

    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice < 0 || numericPrice > 1_000_000) {
      return NextResponse.json({ error: 'Price must be a positive number' }, { status: 400 });
    }

    let photoUrl: string | null = null;
    if (typeof photo_url === 'string' && photo_url.trim()) {
      const url = photo_url.trim();
      if (!/^https?:\/\//i.test(url) && !url.startsWith('/')) {
        return NextResponse.json({ error: 'Photo URL must start with http://, https:// or /' }, { status: 400 });
      }
      photoUrl = url.slice(0, 800);
    }
    const cleanTranslations = sanitizeTranslations(translations);

    const result = await mutateDatabase(() => {
      const menu = get<{ id: string }>('SELECT id FROM menus WHERE id = ?', [menuId]);
      if (!menu) throw new ApiError(404, 'Menu not found');
      if (!canManageRestaurant(request, getRestaurantByMenuId(menuId))) {
        throw new ApiError(403, 'You do not have access to this restaurant. Try opening it from the dashboard.');
      }

      // Only accept a category that belongs to this menu.
      if (category_id) {
        const category = get<{ id: string }>('SELECT id FROM categories WHERE id = ? AND menu_id = ?', [category_id, menuId]);
        if (!category) throw new ApiError(400, 'Category not found in this menu');
      }

      const count = get<{ n: number }>('SELECT COUNT(*) AS n FROM items WHERE menu_id = ?', [menuId]);
      if ((count?.n ?? 0) >= 2000) {
        throw new ApiError(400, 'This menu already has the maximum number of dishes.');
      }

      const id = crypto.randomUUID();
      run(
        `INSERT INTO items (id, menu_id, category_id, name, description, price, photo_url, allergens, dietary_tags, translations, is_available, is_featured)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          menuId,
          category_id || null,
          name,
          typeof description === 'string' ? description.trim().slice(0, 600) || null : null,
          Math.round(numericPrice * 100) / 100,
          photoUrl,
          JSON.stringify(Array.isArray(allergens) ? allergens.map(String).filter(Boolean).slice(0, 20) : []),
          JSON.stringify(Array.isArray(dietary_tags) ? dietary_tags.map(String).filter(Boolean).slice(0, 10) : []),
          cleanTranslations,
          is_available !== false ? 1 : 0,
          is_featured ? 1 : 0,
        ]
      );
      return { id, name, price: Math.round(numericPrice * 100) / 100 };
    });

    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, 'Create item error');
  }
}
