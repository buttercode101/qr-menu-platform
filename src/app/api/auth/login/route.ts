// API route for login
import { NextRequest, NextResponse } from 'next/server';
import { get, run, persistDatabase, syncDatabase } from '@/lib/db';
import { verifyPassword, rehashPassword } from '@/lib/auth';
import { rateLimited } from '@/lib/rate-limit';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: NextRequest) {
  await syncDatabase();

  const limited = rateLimited(request, 'auth:login', 10, 60_000);
  if (limited) return limited;

  try {
    const { email, password } = await request.json().catch(() => ({}));
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!cleanEmail || !EMAIL_RE.test(cleanEmail) || typeof password !== 'string' || !password) {
      return NextResponse.json({ error: 'Enter a valid email and password' }, { status: 400 });
    }

    // Get user
    const user = get<{ id: string; email: string; name: string | null; password_hash: string }>(
      'SELECT * FROM users WHERE email = ?',
      [cleanEmail]
    );

    if (!user) {
      // Generic failure — don't reveal whether the email exists.
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    // Verify password (async — supports legacy salt:hash format)
    let verified = false;
    try {
      verified = await verifyPassword(password, user.password_hash || '');
    } catch {
      verified = false;
    }
    if (!verified) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    // Re-hash with scrypt so future verifications use the new algorithm.
    await rehashPassword(user.id, password);

    // Create session
    const { createSessionToken } = await import('@/lib/auth');
    const token = createSessionToken(user.id);

    // Claim any guest restaurants created in this browser
    const ownerKey = request.cookies.get('owner_key')?.value;
    if (ownerKey) {
      run('UPDATE restaurants SET user_id = ? WHERE owner_key = ?', [user.id, ownerKey]);
    }

    const response = NextResponse.json({
      id: user.id,
      email,
      name: user.name,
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
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}