import { NextRequest, NextResponse } from 'next/server';
import { get, run, persistDatabase, syncDatabase } from '@/lib/db';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string }> }
) {
  await syncDatabase();
  try {
    const { menuId } = await params;
    const { name, description } = await request.json();
    
    if (!name) {
      return NextResponse.json({ error: 'Category name required' }, { status: 400 });
    }
    
    const menu = get('SELECT * FROM menus WHERE id = ?', [menuId]);
    if (!menu) {
      return NextResponse.json({ error: 'Menu not found' }, { status: 404 });
    }
    
    const id = crypto.randomUUID();
    run(
      `INSERT INTO categories (id, menu_id, name, description) VALUES (?, ?, ?, ?)`,
      [id, menuId, name, description || null]
    );
    
    await persistDatabase();
    return NextResponse.json({ id, name });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}