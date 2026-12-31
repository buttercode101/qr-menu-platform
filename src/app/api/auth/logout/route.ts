// API route for logout
import { NextRequest, NextResponse } from 'next/server';
import { destroySession } from '@/lib/auth';
import { persistDatabase, syncDatabase } from '@/lib/db';

export async function POST(request: NextRequest) {
  await syncDatabase();
  let bodyToken: string | undefined;
  try {
    const body = await request.json();
    bodyToken = body?.session_token;
  } catch {
    // No body sent — use cookie
  }

  const token = bodyToken || request.cookies.get('session_token')?.value;
  if (token) {
    destroySession(token);
    await persistDatabase();
  }

  const response = NextResponse.json({ success: true });
  response.cookies.delete('session_token');
  return response;
}