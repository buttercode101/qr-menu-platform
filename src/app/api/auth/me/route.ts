import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken } from '@/lib/auth';
import { syncDatabase } from '@/lib/db';

export async function GET(request: NextRequest) {
  await syncDatabase();
  const token = request.cookies.get('session_token')?.value;

  if (!token) {
    return NextResponse.json({ user: null });
  }

  const user = verifySessionToken(token);
  return NextResponse.json({ user });
}
