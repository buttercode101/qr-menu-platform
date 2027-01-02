// API route for logout
import { NextRequest, NextResponse } from 'next/server';
import { destroySession } from '@/lib/auth';
import { mutateDatabase, syncDatabase } from '@/lib/db';
import { errorResponse } from '@/lib/api-error';

export async function POST(request: NextRequest) {
  await syncDatabase();
  let bodyToken: string | undefined;
  try {
    const body = await request.json();
    bodyToken = typeof body?.session_token === 'string' ? body.session_token : undefined;
  } catch {
    // No body sent — use cookie
  }

  const cookieToken = request.cookies.get('session_token')?.value;
  const token = cookieToken || bodyToken;
  if (token) {
    try {
      await mutateDatabase(() => {
        destroySession(token);
      });
    } catch (error) {
      return errorResponse(error, 'Logout error');
    }
  }

  const response = NextResponse.json({ success: true });
  response.cookies.delete('session_token');
  return response;
}
