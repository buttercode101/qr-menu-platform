import { NextRequest, NextResponse } from 'next/server';
import { get, run, getAll, persistDatabase, syncDatabase } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string }> }
) {
  await syncDatabase();
  try {
    const { menuId } = await params;
    const items = getAll('SELECT * FROM items WHERE menu_id = ? ORDER BY sort_order', [menuId]);
    return NextResponse.json({ items });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string }> }
) {
  await syncDatabase();
  try {
    const { menuId } = await params;
    const { name, description, price, category_id, allergens, dietary_tags, is_available, is_featured } = await request.json();
    
    if (!name || price === undefined) {
      return NextResponse.json({ error: 'Name and price required' }, { status: 400 });
    }
    
    const menu = get('SELECT * FROM menus WHERE id = ?', [menuId]);
    if (!menu) {
      return NextResponse.json({ error: 'Menu not found' }, { status: 404 });
    }
    
    const id = crypto.randomUUID();
    run(
      `INSERT INTO items (id, menu_id, category_id, name, description, price, allergens, dietary_tags, is_available, is_featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        menuId,
        category_id || null,
        name,
        description || null,
        price,
        JSON.stringify(allergens || []),
        JSON.stringify(dietary_tags || []),
        is_available !== false ? 1 : 0,
        is_featured ? 1 : 0
      ]
    );
    
    await persistDatabase();
    return NextResponse.json({ id, name, price });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}