// API route for logout
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  const { session_token } = await request.json();
  
  if (!session_token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  
  // Import createSessionToken and destroySession from auth
  const { destroySession } = await import('@/lib/auth');
  await destroySession(session_token);
  
  const response = NextResponse.json({ success: true });
  response.cookies.delete('session_token');
  
  return response;
}