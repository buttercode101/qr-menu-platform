import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const token = request.cookies.get('session_token')?.value;
  
  if (!token) {
    return NextResponse.json({ user: null });
  }
  
  const user = verifySessionToken(token);
  return NextResponse.json({ user });
}