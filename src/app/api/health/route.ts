import { NextResponse } from 'next/server';
import { get, syncDatabase } from '@/lib/db';

export const dynamic = 'force-dynamic';

// Minimal public liveness probe. Never expose storage paths, environment flags, or error details.
export async function GET() {
  try {
    await syncDatabase();
    get<{ ok: number }>('SELECT 1 AS ok');
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Health check failed:', err);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
