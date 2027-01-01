import { NextRequest, NextResponse } from 'next/server';
import { get, getAll, run, persistDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden, getRestaurantByMenuId } from '@/lib/ownership';

type IncomingItem = {
  name?: unknown;
  description?: unknown;
  price?: unknown;
  dietary_tags?: unknown;
  allergens?: unknown;
  is_featured?: unknown;
  photo_url?: unknown;
};
type IncomingCategory = { name?: unknown; items?: IncomingItem[] };

// POST /api/menus/[menuId]/items/import — bulk-create categories + dishes from a parsed menu.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string }> }
) {
  await syncDatabase();
  try {
    const { menuId } = await params;
    const menu = get<{ id: string; restaurant_id: string }>('SELECT id, restaurant_id FROM menus WHERE id = ?', [menuId]);
    if (!menu) return NextResponse.json({ error: 'Menu not found' }, { status: 404 });
    if (!canManageRestaurant(request, getRestaurantByMenuId(menuId))) return forbidden();

    const body = await request.json().catch(() => ({}));
    const incoming: IncomingCategory[] = Array.isArray(body.categories) ? body.categories : [];
    if (incoming.length === 0) {
      return NextResponse.json({ error: 'Nothing to import' }, { status: 400 });
    }
    if (incoming.length > 40) {
      return NextResponse.json({ error: 'Too many categories in one import (max 40).' }, { status: 400 });
    }

    const maxCat = get<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM categories WHERE menu_id = ?', [menuId]);
    const maxItem = get<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM items WHERE menu_id = ?', [menuId]);
    let catOrder = (maxCat?.m ?? -1) + 1;
    let itemOrder = (maxItem?.m ?? -1) + 1;
    let itemCount = 0;

    const created: { id: string; name: string; description: string | null; sort_order: number }[] = [];

    for (const cat of incoming) {
      const catName = typeof cat.name === 'string' ? cat.name.trim().slice(0, 80) : '';
      const catItems = Array.isArray(cat.items) ? cat.items : [];
      if (!catName || catItems.length === 0) continue;
      if (itemCount + catItems.length > 300) {
        return NextResponse.json({ error: 'Too many dishes in one import (max 300).' }, { status: 400 });
      }

      const categoryId = crypto.randomUUID();
      run(
        `INSERT INTO categories (id, menu_id, name, description, sort_order) VALUES (?, ?, ?, ?, ?)`,
        [categoryId, menuId, catName, null, catOrder++]
      );
      created.push({ id: categoryId, name: catName, description: null, sort_order: catOrder - 1 });

      for (const raw of catItems) {
        const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 120) : '';
        const price = Number(raw.price);
        if (!name || !Number.isFinite(price) || price < 0) continue;
        const description = typeof raw.description === 'string' ? raw.description.trim().slice(0, 600) || null : null;
        const dietary = Array.isArray(raw.dietary_tags) ? raw.dietary_tags.map(String).filter(Boolean).slice(0, 10) : [];
        const allergens = Array.isArray(raw.allergens) ? raw.allergens.map(String).filter(Boolean).slice(0, 20) : [];
        let photoUrl: string | null = null;
        if (typeof raw.photo_url === 'string' && raw.photo_url.trim()) {
          const candidate = raw.photo_url.trim();
          if (/^https?:\/\//i.test(candidate) || candidate.startsWith('/')) {
            photoUrl = candidate.slice(0, 800);
          }
        }
        run(
          `INSERT INTO items (id, menu_id, category_id, name, description, price, photo_url, allergens, dietary_tags, is_available, is_featured, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          [
            crypto.randomUUID(),
            menuId,
            categoryId,
            name,
            description,
            Math.round(price * 100) / 100,
            photoUrl,
            JSON.stringify(allergens),
            JSON.stringify(dietary),
            raw.is_featured ? 1 : 0,
            itemOrder++,
          ]
        );
        itemCount++;
      }
    }

    if (itemCount === 0) {
      return NextResponse.json({ error: 'No valid dishes found. Check that each dish has a price.' }, { status: 400 });
    }

    await persistDatabase();
    return NextResponse.json({ categories_created: created.length, items_created: itemCount, categories: created });
  } catch (error) {
    console.error('Error importing menu:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
