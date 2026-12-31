import { NextRequest, NextResponse } from 'next/server';
import { run, persistDatabase, syncDatabase } from '@/lib/db';

export async function POST(request: NextRequest) {
  await syncDatabase();
  try {
    const body = await request.json();
    const { restaurant_id, rating, comment, user_email } = body;
    
    if (!restaurant_id || !rating) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }
    
    run(
      `INSERT INTO reviews (restaurant_id, rating, comment, user_email) VALUES (?, ?, ?, ?)`,
      [restaurant_id, rating, comment || null, user_email || null]
    );
    
    // Record analytics
    run(
      `INSERT INTO analytics_events (restaurant_id, type, data) VALUES (?, 'review', ?)`,
      [restaurant_id, JSON.stringify({ rating, comment })]
    );
    
    await persistDatabase();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}