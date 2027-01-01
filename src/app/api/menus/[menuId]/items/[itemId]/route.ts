import { NextRequest, NextResponse } from 'next/server';
import { get, run, persistDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden, getRestaurantByMenuId } from '@/lib/ownership';
import { sanitizeTranslations } from '@/lib/translations';

type ItemRow = {
  id: string;
  menu_id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price: number;
  allergens: string | null;
  dietary_tags: string | null;
  is_available: number;
  is_featured: number;
  sort_order: number;
};

function serializeList(value: unknown): string | null {
  if (value === undefined) return null;
  if (Array.isArray(value)) return JSON.stringify(value.map(String).filter(Boolean));
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return JSON.stringify(parsed.map(String).filter(Boolean));
    } catch {
      // plain comma-separated input
    }
    return JSON.stringify(value.split(',').map(s => s.trim()).filter(Boolean));
  }
  return null;
}

// PATCH /api/menus/[menuId]/items/[itemId] — update a dish (edit, availability, featured…)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string; itemId: string }> }
) {
  await syncDatabase();
  try {
    const { menuId, itemId } = await params;
    const existing = get<ItemRow>('SELECT * FROM items WHERE id = ? AND menu_id = ?', [itemId, menuId]);
    if (!existing) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }
    if (!canManageRestaurant(request, getRestaurantByMenuId(menuId))) return forbidden();

    const body = await request.json().catch(() => ({}));
    const fields: string[] = [];
    const values: unknown[] = [];

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });
      fields.push('name = ?');
      values.push(name);
    }
    if (body.description !== undefined) {
      fields.push('description = ?');
      values.push(String(body.description || '').trim() || null);
    }
    if (body.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price < 0) {
        return NextResponse.json({ error: 'Price must be a positive number' }, { status: 400 });
      }
      fields.push('price = ?');
      values.push(price);
    }
    if (body.category_id !== undefined) {
      fields.push('category_id = ?');
      values.push(body.category_id || null);
    }
    if (body.allergens !== undefined) {
      fields.push('allergens = ?');
      values.push(serializeList(body.allergens));
    }
    if (body.dietary_tags !== undefined) {
      fields.push('dietary_tags = ?');
      values.push(serializeList(body.dietary_tags));
    }
    if (body.is_available !== undefined) {
      fields.push('is_available = ?');
      values.push(body.is_available ? 1 : 0);
    }
    if (body.is_featured !== undefined) {
      fields.push('is_featured = ?');
      values.push(body.is_featured ? 1 : 0);
    }
    if (body.photo_url !== undefined) {
      if (body.photo_url === null || body.photo_url === '') {
        fields.push('photo_url = ?');
        values.push(null);
      } else {
        const url = String(body.photo_url).trim();
        if (!/^https?:\/\//i.test(url) && !url.startsWith('/')) {
          return NextResponse.json({ error: 'Photo URL must start with http://, https:// or /' }, { status: 400 });
        }
        fields.push('photo_url = ?');
        values.push(url.slice(0, 800));
      }
    }
    if (body.translations !== undefined) {
      fields.push('translations = ?');
      values.push(sanitizeTranslations(body.translations));
    }

    if (fields.length === 0) {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
    }

    fields.push("updated_at = datetime('now')");
    run(`UPDATE items SET ${fields.join(', ')} WHERE id = ? AND menu_id = ?`, [...values, itemId, menuId]);
    const updated = get<ItemRow>('SELECT * FROM items WHERE id = ?', [itemId]);

    await persistDatabase();
    return NextResponse.json({ item: updated });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string; itemId: string }> }
) {
  await syncDatabase();
  try {
    const { menuId, itemId } = await params;
    const menu = get('SELECT * FROM menus WHERE id = ?', [menuId]);
    if (!menu) {
      return NextResponse.json({ error: 'Menu not found' }, { status: 404 });
    }
    if (!canManageRestaurant(request, getRestaurantByMenuId(menuId))) return forbidden();

    // Keep historical order_items intact so past tickets still read correctly.
    run('DELETE FROM items WHERE id = ? AND menu_id = ?', [itemId, menuId]);

    await persistDatabase();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
