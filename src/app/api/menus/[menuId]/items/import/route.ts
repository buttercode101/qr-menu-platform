import { NextRequest, NextResponse } from 'next/server';
import { get, run, getAll, mutateDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, getRestaurantByMenuId } from '@/lib/ownership';
import { ApiError, errorResponse } from '@/lib/api-error';
import { enforceRateLimit } from '@/lib/rate-limit';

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

type PreparedItem = {
  name: string;
  description: string | null;
  price: number;
  photoUrl: string | null;
  allergens: string[];
  dietary: string[];
  isFeatured: number;
};
type PreparedCategory = { name: string; items: PreparedItem[] };

function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function parsePrice(raw: unknown): number | null {
  let value: number;
  if (typeof raw === 'number') {
    value = raw;
  } else if (typeof raw === 'string') {
    let cleaned = raw
      .trim()
      .replace(/[A-Za-z]+\.?/g, '')
      .replace(/[^\d.,-]/g, '');
    if (!cleaned) return null;
    if (cleaned.includes(',') && cleaned.includes('.')) {
      // Whichever separator comes last is the decimal separator.
      if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
        cleaned = cleaned.replace(/\./g, '').replace(',', '.');
      } else {
        cleaned = cleaned.replace(/,/g, '');
      }
    } else if (cleaned.includes(',')) {
      const parts = cleaned.split(',');
      if (parts.length > 2) cleaned = parts.join('');
      else if (parts[1]?.length === 3 && parts[0].length <= 3) cleaned = parts.join(''); // 1,250 = thousands
      else cleaned = cleaned.replace(',', '.'); // 12,50 = decimal
    } else if ((cleaned.match(/\./g) || []).length > 1) {
      const parts = cleaned.split('.');
      if (parts[parts.length - 1]?.length === 3) cleaned = parts.join(''); // 1.250.000 = thousands
      else cleaned = parts.slice(0, -1).join('') + '.' + parts[parts.length - 1];
    }
    value = Number(cleaned);
  } else {
    return null;
  }
  if (!Number.isFinite(value) || value < 0 || value > 1_000_000) return null;
  return Math.round(value * 100) / 100;
}

// POST /api/menus/[menuId]/items/import — bulk-create categories + dishes from a parsed menu.
// The whole import runs in one transaction; duplicates are skipped by default.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string }> }
) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'imports', 10, 60_000);
  if (limited) return limited;
  try {
    const { menuId } = await params;
    const body = await request.json().catch(() => ({}));
    const incoming: IncomingCategory[] = Array.isArray(body.categories) ? body.categories : [];
    if (incoming.length === 0) {
      return NextResponse.json({ error: 'Nothing to import' }, { status: 400 });
    }
    if (incoming.length > 40) {
      return NextResponse.json({ error: 'Too many categories in one import (max 40).' }, { status: 400 });
    }
    const skipDuplicates = body.skip_duplicates !== false;
    const rawItemCount = incoming.reduce(
      (sum, cat) => sum + (Array.isArray(cat.items) ? cat.items.length : 0),
      0
    );
    if (rawItemCount > 1000) {
      return NextResponse.json({ error: 'Too many dishes in one import (max 300).' }, { status: 400 });
    }

    const result = await mutateDatabase(() => {
      const menu = get<{ id: string; restaurant_id: string }>(
        'SELECT id, restaurant_id FROM menus WHERE id = ?',
        [menuId]
      );
      if (!menu) throw new ApiError(404, 'Menu not found');
      if (!canManageRestaurant(request, getRestaurantByMenuId(menuId))) {
        throw new ApiError(403, 'You do not have access to this restaurant. Try opening it from the dashboard.');
      }

      const existingRows = getAll<{ name: string }>('SELECT name FROM items WHERE menu_id = ?', [menuId]);
      const seenNames = new Set(
        skipDuplicates ? existingRows.map(r => normalizeName(r.name)).filter(Boolean) : []
      );
      const duplicates: { name: string; category: string }[] = [];
      const invalid: { name: string; category: string }[] = [];
      const prepared: PreparedCategory[] = [];

      for (const cat of incoming) {
        const catName = typeof cat.name === 'string' ? cat.name.trim().slice(0, 80) : '';
        const catItems = Array.isArray(cat.items) ? cat.items : [];
        if (!catName || catItems.length === 0) continue;

        const items: PreparedItem[] = [];
        for (const raw of catItems) {
          const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 120) : '';
          const price = parsePrice(raw.price);
          if (!name || price === null) {
            if (name) invalid.push({ name, category: catName });
            continue;
          }
          const key = normalizeName(name);
          if (skipDuplicates && seenNames.has(key)) {
            duplicates.push({ name, category: catName });
            continue;
          }
          seenNames.add(key);

          const dietary = Array.isArray(raw.dietary_tags)
            ? raw.dietary_tags.map(String).filter(Boolean).slice(0, 10)
            : [];
          const allergens = Array.isArray(raw.allergens)
            ? raw.allergens.map(String).filter(Boolean).slice(0, 20)
            : [];
          let photoUrl: string | null = null;
          if (typeof raw.photo_url === 'string' && raw.photo_url.trim()) {
            const candidate = raw.photo_url.trim();
            if (/^https?:\/\//i.test(candidate) || candidate.startsWith('/')) {
              photoUrl = candidate.slice(0, 800);
            }
          }
          items.push({
            name,
            description:
              typeof raw.description === 'string'
                ? raw.description.trim().slice(0, 600) || null
                : null,
            price,
            photoUrl,
            allergens,
            dietary,
            isFeatured: raw.is_featured ? 1 : 0,
          });
        }
        if (items.length > 0) prepared.push({ name: catName, items });
      }

      const itemCount = prepared.reduce((sum, cat) => sum + cat.items.length, 0);
      if (itemCount === 0) {
        if (duplicates.length > 0) {
          throw new ApiError(400, 'All of those dishes are already on this menu.');
        }
        throw new ApiError(400, 'No valid dishes found. Check that each dish has a price.');
      }
      if (itemCount > 300) {
        throw new ApiError(400, 'Too many dishes in one import (max 300).');
      }

      const maxCat = get<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM categories WHERE menu_id = ?', [menuId]);
      const maxItem = get<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM items WHERE menu_id = ?', [menuId]);
      let catOrder = (maxCat?.m ?? -1) + 1;
      let itemOrder = (maxItem?.m ?? -1) + 1;
      const created: { id: string; name: string; description: string | null; sort_order: number }[] = [];

      for (const cat of prepared) {
        const categoryId = crypto.randomUUID();
        run(
          `INSERT INTO categories (id, menu_id, name, description, sort_order) VALUES (?, ?, ?, ?, ?)`,
          [categoryId, menuId, cat.name, null, catOrder]
        );
        created.push({ id: categoryId, name: cat.name, description: null, sort_order: catOrder });
        catOrder++;

        for (const item of cat.items) {
          run(
            `INSERT INTO items (id, menu_id, category_id, name, description, price, photo_url, allergens, dietary_tags, is_available, is_featured, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
            [
              crypto.randomUUID(),
              menuId,
              categoryId,
              item.name,
              item.description,
              item.price,
              item.photoUrl,
              JSON.stringify(item.allergens),
              JSON.stringify(item.dietary),
              item.isFeatured,
              itemOrder++,
            ]
          );
        }
      }

      return {
        categories_created: created.length,
        items_created: itemCount,
        categories: created,
        duplicates_skipped: duplicates.slice(0, 50),
        duplicates_count: duplicates.length,
        invalid_skipped: invalid.length,
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, 'Import menu error');
  }
}
