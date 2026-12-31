import { NextRequest, NextResponse } from 'next/server';
import { getAll, syncDatabase } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string }> }
) {
  await syncDatabase();
  try {
    const { menuId } = await params;
    const categories = getAll('SELECT * FROM categories WHERE menu_id = ? ORDER BY sort_order', [menuId]);
    return NextResponse.json({ categories });
  } catch (error) {
    console.error('Error fetching categories:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}