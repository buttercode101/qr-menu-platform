// API route for signup
import { NextRequest, NextResponse } from 'next/server';
import { run, getUserByEmail, mutateDatabase, syncDatabase } from '@/lib/db';
import { hashPassword, createSessionToken } from '@/lib/auth';
import { claimGuestRestaurants } from '@/lib/ownership';
import { enforceRateLimit } from '@/lib/rate-limit';
import { signupSchema, firstIssue } from '@/lib/validation';
import { ApiError, errorResponse } from '@/lib/api-error';

export async function POST(request: NextRequest) {
  await syncDatabase();

  const limited = await enforceRateLimit(request, 'auth:signup', 5, 60_000);
  if (limited) return limited;

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
    }
    const { email: cleanEmail, password, name: cleanName } = parsed.data;

    const hashed = hashPassword(password);
    const ownerKey = request.cookies.get('owner_key')?.value;
    const userId = crypto.randomUUID();
    let claimed = 0;

    const token = await mutateDatabase(() => {
      if (getUserByEmail(cleanEmail)) {
        throw new ApiError(409, 'User already exists');
      }
      run(
        `INSERT INTO users (id, email, name, password_hash) VALUES (?, ?, ?, ?)`,
        [userId, cleanEmail, cleanName, hashed]
      );

      // Claim only unclaimed guest restaurants; claiming revokes their guest key.
      claimed = claimGuestRestaurants(userId, ownerKey);

      return createSessionToken(userId);
    });

    const response = NextResponse.json({
      id: userId,
      email: cleanEmail,
      name: cleanName,
    });
    response.cookies.set('session_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60,
      path: '/',
    });
    if (claimed > 0) {
      response.cookies.set('owner_key', '', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 0,
        path: '/',
      });
    }
    return response;
  } catch (error) {
    return errorResponse(error, 'Signup error');
  }
}
