// API route for login
import { NextRequest, NextResponse } from 'next/server';
import { get, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { verifyPassword, hashPassword, createSessionToken } from '@/lib/auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { loginSchema } from '@/lib/validation';
import { errorResponse } from '@/lib/api-error';

export async function POST(request: NextRequest) {
  await syncDatabase();

  const limited = await enforceRateLimit(request, 'auth:login', 10, 60_000);
  if (limited) return limited;

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Enter a valid email and password' }, { status: 400 });
    }
    const { email: cleanEmail, password } = parsed.data;

    const user = get<{ id: string; email: string; name: string | null; password_hash: string | null }>(
      'SELECT * FROM users WHERE email = ?',
      [cleanEmail]
    );

    if (!user) {
      // Generic failure — don't reveal whether the email exists.
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    let verified = false;
    try {
      verified = await verifyPassword(password, user.password_hash || '');
    } catch {
      verified = false;
    }
    if (!verified) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    // Upgrade legacy hashes to scrypt inside the same transaction as the session.
    const needsRehash = !user.password_hash?.startsWith('scrypt$');
    const upgradedHash = needsRehash ? hashPassword(password) : null;
    const ownerKey = request.cookies.get('owner_key')?.value;

    const token = await mutateDatabase(() => {
      if (upgradedHash) {
        run('UPDATE users SET password_hash = ?, updated_at = datetime(\'now\') WHERE id = ?', [
          upgradedHash,
          user.id,
        ]);
      }
      // Claim any guest restaurants created in this browser.
      if (ownerKey && ownerKey.length >= 16) {
        run('UPDATE restaurants SET user_id = ? WHERE owner_key = ?', [user.id, ownerKey]);
      }
      return createSessionToken(user.id);
    });

    const response = NextResponse.json({
      id: user.id,
      email: cleanEmail,
      name: user.name,
    });
    response.cookies.set('session_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60,
      path: '/',
    });
    return response;
  } catch (error) {
    return errorResponse(error, 'Login error');
  }
}
