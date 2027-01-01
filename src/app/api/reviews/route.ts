import { NextRequest, NextResponse } from 'next/server';
import { get, run, persistDatabase, syncDatabase } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';

export async function POST(request: NextRequest) {
  await syncDatabase();
  const limited = rateLimit(request, 'reviews', 12, 60_000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many requests — please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfter) } }
    );
  }
  try {
    const body = await request.json().catch(() => ({}));
    const { restaurant_id, rating, comment, user_email } = body;

    const numericRating = Math.floor(Number(rating));
    if (!restaurant_id || typeof restaurant_id !== 'string' || !Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      return NextResponse.json({ error: 'A rating between 1 and 5 is required' }, { status: 400 });
    }
    const restaurant = get<{ id: string }>('SELECT id FROM restaurants WHERE id = ?', [restaurant_id]);
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    const cleanComment = typeof comment === 'string' && comment.trim() ? comment.trim().slice(0, 1000) : null;
    const cleanEmail = typeof user_email === 'string' && user_email.trim() ? user_email.trim().slice(0, 160) : null;

    run(
      `INSERT INTO reviews (id, restaurant_id, rating, comment, user_email) VALUES (?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), restaurant.id, numericRating, cleanComment, cleanEmail]
    );

    run(
      `INSERT INTO analytics_events (id, restaurant_id, type, data) VALUES (?, ?, 'review', ?)`,
      [crypto.randomUUID(), restaurant.id, JSON.stringify({ rating: numericRating })]
    );

    await persistDatabase();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
