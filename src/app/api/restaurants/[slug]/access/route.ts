import { NextRequest, NextResponse } from 'next/server';
import { get, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden } from '@/lib/ownership';

// GET /api/restaurants/[slug]/access — returns the guest recovery key to the owner only.
// This lets a guest-mode owner save a private link and restore access on another device
// (or after clearing cookies) without creating an account.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  try {
    const { slug } = await params;
    const row = get<{ id: string; owner_key: string | null; user_id: string | null; name: string }>(
      'SELECT id, owner_key, user_id, name FROM restaurants WHERE slug = ?',
      [slug]
    );
    if (!row) return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    if (!canManageRestaurant(request, row)) return forbidden();
    if (!row.owner_key) {
      return NextResponse.json({ error: 'This restaurant is tied to an account — sign in to manage it.' }, { status: 404 });
    }
    return NextResponse.json({ recovery_key: row.owner_key, restaurant_name: row.name, slug });
  } catch (error) {
    console.error('Error reading access key:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
