import { NextRequest, NextResponse } from 'next/server';
import { get, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, getRestaurantByMenuId } from '@/lib/ownership';
import { sanitizeTranslations } from '@/lib/translations';
import { ApiError, errorResponse } from '@/lib/api-error';
import { enforceRateLimit } from '@/lib/rate-limit';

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
  const limited = await enforceRateLimit(request, 'items:write', 120, 60_000);
  if (limited) return limited;
  try {
    const { menuId, itemId } = await params;
    const body = await request.json().catch(() => ({}));

    const updated = await mutateDatabase(() => {
      const existing = get<ItemRow>('SELECT * FROM items WHERE id = ? AND menu_id = ?', [itemId, menuId]);
      if (!existing) throw new ApiError(404, 'Item not found');
      if (!canManageRestaurant(request, getRestaurantByMenuId(menuId))) {
        throw new ApiError(403, 'You do not have access to this restaurant. Try opening it from the dashboard.');
      }

      const fields: string[] = [];
      const values: unknown[] = [];

      if (body.name !== undefined) {
        const name = String(body.name).trim().slice(0, 120);
        if (!name) throw new ApiError(400, 'Name is required');
        fields.push('name = ?');
        values.push(name);
      }
      if (body.description !== undefined) {
        fields.push('description = ?');
        values.push(String(body.description || '').trim().slice(0, 600) || null);
      }
      if (body.price !== undefined) {
        const price = Number(body.price);
        if (!Number.isFinite(price) || price < 0 || price > 1_000_000) {
          throw new ApiError(400, 'Price must be a positive number');
        }
        fields.push('price = ?');
        values.push(Math.round(price * 100) / 100);
      }
      if (body.category_id !== undefined) {
        if (body.category_id) {
          const category = get<{ id: string }>(
            'SELECT id FROM categories WHERE id = ? AND menu_id = ?',
            [body.category_id, menuId]
          );
          if (!category) throw new ApiError(400, 'Category not found in this menu');
        }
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
            throw new ApiError(400, 'Photo URL must start with http://, https:// or /');
          }
          fields.push('photo_url = ?');
          values.push(url.slice(0, 800));
        }
      }
      if (body.translations !== undefined) {
        fields.push('translations = ?');
        values.push(sanitizeTranslations(body.translations));
      }

      if (fields.length === 0) throw new ApiError(400, 'Nothing to update');

      fields.push("updated_at = datetime('now')");
      run(`UPDATE items SET ${fields.join(', ')} WHERE id = ? AND menu_id = ?`, [...values, itemId, menuId]);
      return get<ItemRow>('SELECT * FROM items WHERE id = ?', [itemId]);
    });

    return NextResponse.json({ item: updated });
  } catch (error) {
    return errorResponse(error, 'Update item error');
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string; itemId: string }> }
) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'items:write', 120, 60_000);
  if (limited) return limited;
  try {
    const { menuId, itemId } = await params;

    await mutateDatabase(() => {
      const menu = get<{ id: string }>('SELECT id FROM menus WHERE id = ?', [menuId]);
      if (!menu) throw new ApiError(404, 'Menu not found');
      if (!canManageRestaurant(request, getRestaurantByMenuId(menuId))) {
        throw new ApiError(403, 'You do not have access to this restaurant. Try opening it from the dashboard.');
      }
      // Keep historical order_items intact so past tickets still read correctly.
      run('DELETE FROM items WHERE id = ? AND menu_id = ?', [itemId, menuId]);
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, 'Delete item error');
  }
}
