import { NextRequest, NextResponse } from 'next/server';
import { getAllRestaurants, get, getAll, syncDatabase } from '@/lib/db';

// GET /api/restaurants/[slug] - find restaurant by slug
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  const { slug } = await params;
  
  try {
    const restaurant = get<any>('SELECT * FROM restaurants WHERE slug = ?', [slug]);
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    return NextResponse.json({ restaurant });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}