// API route for signup
import { NextRequest, NextResponse } from 'next/server';
import { initDatabase, run, get, createUser, getUserByEmail } from '@/lib/db';
import { hashPassword } from '@/lib/auth';

initDatabase();

export async function POST(request: NextRequest) {
  try {
    const { email, password, name } = await request.json();
    
    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }
    
    if (name && typeof name !== 'string') {
      return NextResponse.json({ error: 'Invalid name' }, { status: 400 });
    }
    
    // Check if user already exists
    const existing = getUserByEmail(email);
    if (existing) {
      return NextResponse.json({ error: 'User already exists' }, { status: 409 });
    }
    
    // Create user
    const result = createUser({
      email,
      name,
      password_hash: hashPassword(password),
    });
    
    // Get the inserted user ID
    const userId = result.lastInsertRowid ? String(result.lastInsertRowid) : '';
    
    // Create session
    const { createSessionToken } = await import('@/lib/auth');
    const token = createSessionToken(userId);
    
    // Set cookie
    const response = NextResponse.json({
      id: userId,
      email,
      name,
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
    console.error('Signup error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
