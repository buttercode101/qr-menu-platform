import { NextRequest, NextResponse } from 'next/server';
import { get, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { enforceRateLimit } from '@/lib/rate-limit';
import { reviewSchema } from '@/lib/validation';
import { ApiError, errorResponse } from '@/lib/api-error';

export async function POST(request: NextRequest) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'reviews', 12, 60_000);
  if (limited) return limited;
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'A rating between 1 and 5 is required' }, { status: 400 });
    }
    const { restaurant_id, rating, comment, user_email } = parsed.data;
    const cleanComment = typeof comment === 'string' && comment.trim() ? comment.trim().slice(0, 1000) : null;
    const cleanEmail = typeof user_email === 'string' && user_email.trim() ? user_email.trim().slice(0, 160) : null;

    await mutateDatabase(() => {
      const restaurant = get<{ id: string }>('SELECT id FROM restaurants WHERE id = ?', [restaurant_id]);
      if (!restaurant) throw new ApiError(404, 'Restaurant not found');

      run(
        `INSERT INTO reviews (id, restaurant_id, rating, comment, user_email) VALUES (?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), restaurant.id, rating, cleanComment, cleanEmail]
      );
      run(
        `INSERT INTO analytics_events (id, restaurant_id, type, data) VALUES (?, ?, 'review', ?)`,
        [crypto.randomUUID(), restaurant.id, JSON.stringify({ rating })]
      );
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, 'Create review error');
  }
}
