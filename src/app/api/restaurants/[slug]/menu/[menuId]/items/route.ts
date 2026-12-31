import { NextRequest, NextResponse } from 'next/server';
import { getAll } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string }> }
) {
  try {
    const { menuId } = await params;
    const items = getAll('SELECT * FROM items WHERE menu_id = ? ORDER BY sort_order', [menuId]);
    return NextResponse.json({ items });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}