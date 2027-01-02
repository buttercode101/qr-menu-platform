import { NextRequest, NextResponse } from 'next/server';
import { get, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant } from '@/lib/ownership';
import { ApiError, errorResponse } from '@/lib/api-error';
import { enforceRateLimit } from '@/lib/rate-limit';

// PATCH /api/restaurants/[slug]/menus/[menuId] — rename or publish/unpublish a menu (owner only).
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; menuId: string }> }
) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'menus:write', 60, 60_000);
  if (limited) return limited;
  try {
    const { slug, menuId } = await params;
    const body = await request.json().catch(() => ({}));

    const menu = await mutateDatabase(() => {
      const row = get<{
        menu_id: string;
        is_published: number | null;
        restaurant_id: string;
        user_id: string | null;
        owner_key: string | null;
      }>(
        `SELECT m.id AS menu_id, m.is_published, r.id AS restaurant_id, r.user_id, r.owner_key
         FROM menus m JOIN restaurants r ON r.id = m.restaurant_id
         WHERE m.id = ? AND r.slug = ?`,
        [menuId, slug]
      );
      if (!row) throw new ApiError(404, 'Menu not found');
      if (
        !canManageRestaurant(request, {
          id: row.restaurant_id,
          user_id: row.user_id,
          owner_key: row.owner_key,
        })
      ) {
        throw new ApiError(403, 'You do not have access to this restaurant. Try opening it from the dashboard.');
      }

      const fields: string[] = [];
      const values: unknown[] = [];
      if (body.title !== undefined) {
        const title = String(body.title).trim();
        if (!title) throw new ApiError(400, 'Menu title is required');
        fields.push('title = ?');
        values.push(title.slice(0, 100));
      }
      if (body.description !== undefined) {
        fields.push('description = ?');
        values.push(String(body.description || '').trim().slice(0, 300) || null);
      }
      if (body.is_published !== undefined) {
        fields.push('is_published = ?');
        values.push(body.is_published ? 1 : 0);
      }
      if (fields.length === 0) throw new ApiError(400, 'Nothing to update');

      fields.push("updated_at = datetime('now')");
      run(`UPDATE menus SET ${fields.join(', ')} WHERE id = ?`, [...values, menuId]);
      return get('SELECT * FROM menus WHERE id = ?', [menuId]);
    });

    return NextResponse.json({ menu });
  } catch (error) {
    return errorResponse(error, 'Update menu error');
  }
}
