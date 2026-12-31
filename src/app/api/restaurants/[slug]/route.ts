import { NextRequest, NextResponse } from 'next/server';
import { get, run, persistDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden } from '@/lib/ownership';

const PUBLIC_COLUMNS = `id, name, slug, description, address, city, state, zip, phone, email, website, logo_url, hero_image_url, created_at, updated_at`;

// GET /api/restaurants/[slug] - public restaurant profile (never exposes owner credentials)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  const { slug } = await params;

  try {
    const restaurant = get<any>(`SELECT ${PUBLIC_COLUMNS} FROM restaurants WHERE slug = ?`, [slug]);
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    return NextResponse.json({ restaurant });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

// PATCH /api/restaurants/[slug] - update owner-managed profile fields
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  try {
    const { slug } = await params;
    const ownerRow = get<{ id: string; user_id: string | null; owner_key: string | null }>(
      'SELECT id, user_id, owner_key FROM restaurants WHERE slug = ?',
      [slug]
    );
    if (!ownerRow) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    if (!canManageRestaurant(request, ownerRow)) return forbidden();

    const body = await request.json().catch(() => ({}));
    const allowed = ['name', 'description', 'address', 'city', 'state', 'zip', 'phone', 'email', 'website'] as const;
    const fields: string[] = [];
    const values: unknown[] = [];

    for (const key of allowed) {
      if (body[key] !== undefined) {
        let value = typeof body[key] === 'string' ? body[key].trim() : body[key];
        if (key === 'name' && !value) {
          return NextResponse.json({ error: 'Restaurant name is required' }, { status: 400 });
        }
        if (key !== 'name' && value === '') value = null;
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (fields.length === 0) {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
    }

    fields.push("updated_at = datetime('now')");
    run(`UPDATE restaurants SET ${fields.join(', ')} WHERE id = ?`, [...values, ownerRow.id]);
    await persistDatabase();

    const restaurant = get<any>(`SELECT ${PUBLIC_COLUMNS} FROM restaurants WHERE id = ?`, [ownerRow.id]);
    return NextResponse.json({ restaurant });
  } catch (error) {
    console.error('Error updating restaurant:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
