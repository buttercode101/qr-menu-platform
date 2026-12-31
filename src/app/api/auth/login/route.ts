// API route for login
import { NextRequest, NextResponse } from 'next/server';
import { get, run, persistDatabase, syncDatabase } from '@/lib/db';
import { verifyPassword } from '@/lib/auth';

export async function POST(request: NextRequest) {
  await syncDatabase();
  try {
    const { email, password } = await request.json();
    
    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }
    
    // Get user
    const user = get<{ id: string; email: string; name: string | null; password_hash: string }>(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );
    
    if (!user) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }
    
    // Verify password
    if (!verifyPassword(password, user.password_hash)) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }
    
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