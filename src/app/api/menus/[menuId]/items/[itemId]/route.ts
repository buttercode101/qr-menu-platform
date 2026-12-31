import { NextRequest, NextResponse } from 'next/server';
import { get, run, persistDatabase, syncDatabase } from '@/lib/db';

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
    
    run('DELETE FROM items WHERE id = ?', [itemId]);
    run('DELETE FROM order_items WHERE item_id = ?', [itemId]);
    
    await persistDatabase();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}