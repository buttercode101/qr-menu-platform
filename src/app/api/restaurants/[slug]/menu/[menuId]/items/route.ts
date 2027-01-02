import { NextRequest, NextResponse } from 'next/server';
import { getAll, get, syncDatabase } from '@/lib/db';
import { canManageRestaurant } from '@/lib/ownership';

type MenuAclRow = {
  menu_id: string;
  is_published: number | null;
  restaurant_id: string;
  user_id: string | null;
  owner_key: string | null;
};

// GET /api/restaurants/[slug]/menu/[menuId]/items
// Published menus are readable publicly; unpublished menus are owner-only.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; menuId: string }> }
) {
  await syncDatabase();
  try {
    const { slug, menuId } = await params;
    const menu = get<MenuAclRow>(
      `SELECT m.id AS menu_id, m.is_published, r.id AS restaurant_id, r.user_id, r.owner_key
       FROM menus m JOIN restaurants r ON r.id = m.restaurant_id
       WHERE m.id = ? AND r.slug = ?`,
      [menuId, slug]
    );
    if (!menu) return NextResponse.json({ error: 'Menu not found' }, { status: 404 });
    const published = menu.is_published !== 0;
    const owner = canManageRestaurant(request, {
      id: menu.restaurant_id,
      user_id: menu.user_id,
      owner_key: menu.owner_key,
    });
    if (!published && !owner) return NextResponse.json({ error: 'Menu not found' }, { status: 404 });

    const items = getAll('SELECT * FROM items WHERE menu_id = ? ORDER BY sort_order', [menuId]);
    return NextResponse.json({ items });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
