import { NextRequest, NextResponse } from 'next/server';
import { get, run, persistDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden, getRestaurantByMenuId } from '@/lib/ownership';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string }> }
) {
  await syncDatabase();
  try {
    const { menuId } = await params;
    const { name, description } = await request.json();
    
    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: 'Category name required' }, { status: 400 });
    }
    
    const menu = get('SELECT * FROM menus WHERE id = ?', [menuId]);
    if (!menu) {
      return NextResponse.json({ error: 'Menu not found' }, { status: 404 });
    }
    if (!canManageRestaurant(request, getRestaurantByMenuId(menuId))) return forbidden();
    
    const id = crypto.randomUUID();
    run(
      `INSERT INTO categories (id, menu_id, name, description) VALUES (?, ?, ?, ?)`,
      [id, menuId, String(name).trim(), description || null]
    );
    
    await persistDatabase();
    return NextResponse.json({ id, name: String(name).trim() });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}