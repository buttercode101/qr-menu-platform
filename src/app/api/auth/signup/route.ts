// API route for signup
import { NextRequest, NextResponse } from 'next/server';
import { initDatabase, run, createUser, getUserByEmail, persistDatabase, syncDatabase } from '@/lib/db';
import { hashPassword } from '@/lib/auth';
import { rateLimited } from '@/lib/rate-limit';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

initDatabase();

export async function POST(request: NextRequest) {
  await syncDatabase();

  const limited = rateLimited(request, 'auth:signup', 5, 60_000);
  if (limited) return limited;

  try {
    const { email, password, name } = await request.json().catch(() => ({}));
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanName = typeof name === 'string' && name.trim() ? name.trim() : '';

    if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
      return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
    }
    if (cleanName && cleanName.length < 2) {
      return NextResponse.json({ error: 'Name must be at least 2 characters' }, { status: 400 });
    }

    // Check if user already exists
    const existing = getUserByEmail(cleanEmail);
    if (existing) {
      return NextResponse.json({ error: 'User already exists' }, { status: 409 });
    }

    // Create user
    const hashed = hashPassword(password);
    createUser({
      email: cleanEmail,
      name: cleanName,
      password_hash: hashed,
    });

    // Get the inserted user ID (UUID generated inside createUser)
    const created = getUserByEmail(cleanEmail);
    const userId = created?.id || '';

    // Claim any guest restaurants created in this browser
    const ownerKey = request.cookies.get('owner_key')?.value;
    if (ownerKey && userId) {
      run('UPDATE restaurants SET user_id = ? WHERE owner_key = ?', [userId, ownerKey]);
    }

    // Create session
    const { createSessionToken } = await import('@/lib/auth');
    const token = createSessionToken(userId);

    // Set cookie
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

    await persistDatabase();
    return response;
  } catch (error) {
    console.error('Signup error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}