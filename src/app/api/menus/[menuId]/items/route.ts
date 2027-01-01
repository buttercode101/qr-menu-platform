import { NextRequest, NextResponse } from 'next/server';
import { get, run, getAll, persistDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden, getRestaurantByMenuId } from '@/lib/ownership';
import { sanitizeTranslations } from '@/lib/translations';



export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string }> }
) {
  await syncDatabase();
  try {
    const { menuId } = await params;
    if (!canManageRestaurant(request, getRestaurantByMenuId(menuId))) return forbidden();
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
  try {
    const { menuId } = await params;
    const { name, description, price, category_id, allergens, dietary_tags, is_available, is_featured, photo_url, translations } = await request.json();

    if (!name || !String(name).trim() || price === undefined || price === null || price === '') {
      return NextResponse.json({ error: 'Name and price required' }, { status: 400 });
    }

    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      return NextResponse.json({ error: 'Price must be a positive number' }, { status: 400 });
    }

    const menu = get('SELECT * FROM menus WHERE id = ?', [menuId]);
    if (!menu) {
      return NextResponse.json({ error: 'Menu not found' }, { status: 404 });
    }
    if (!canManageRestaurant(request, getRestaurantByMenuId(menuId))) return forbidden();

    // Only accept a category that belongs to this menu
    if (category_id) {
      const category = get<{ id: string }>('SELECT id FROM categories WHERE id = ? AND menu_id = ?', [category_id, menuId]);
      if (!category) {
        return NextResponse.json({ error: 'Category not found in this menu' }, { status: 400 });
      }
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

    const id = crypto.randomUUID();
    run(
      `INSERT INTO items (id, menu_id, category_id, name, description, price, photo_url, allergens, dietary_tags, translations, is_available, is_featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        menuId,
        category_id || null,
        String(name).trim(),
        description || null,
        numericPrice,
        photoUrl,
        JSON.stringify(Array.isArray(allergens) ? allergens.map(String).filter(Boolean) : []),
        JSON.stringify(Array.isArray(dietary_tags) ? dietary_tags.map(String).filter(Boolean) : []),
        cleanTranslations,
        is_available !== false ? 1 : 0,
        is_featured ? 1 : 0
      ]
    );

    await persistDatabase();
    return NextResponse.json({ id, name: String(name).trim(), price: numericPrice });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
