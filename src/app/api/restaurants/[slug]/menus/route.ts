import { NextRequest, NextResponse } from 'next/server';
import { get, getAll, run, persistDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden } from '@/lib/ownership';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  const { slug } = await params;
  
  try {
    const restaurant = get<{ id: string }>('SELECT * FROM restaurants WHERE slug = ?', [slug]);
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    
    const menus = getAll('SELECT * FROM menus WHERE restaurant_id = ? ORDER BY created_at DESC', [restaurant.id]);
    return NextResponse.json({ menus });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  try {
    const { slug } = await params;
    const { title, description } = await request.json();
    
    const restaurant = get<{ id: string; user_id: string | null; owner_key: string | null }>('SELECT * FROM restaurants WHERE slug = ?', [slug]);
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    if (!canManageRestaurant(request, restaurant)) return forbidden();
    
    const menuId = crypto.randomUUID();
    run(
      `INSERT INTO menus (id, restaurant_id, title, description, is_published) VALUES (?, ?, ?, ?, 1)`,
      [menuId, restaurant.id, title || 'Menu', description || null]
    );
    
    await persistDatabase();
    return NextResponse.json({ id: menuId, title });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}