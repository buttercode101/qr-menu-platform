import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken, revokeAllSessions } from '@/lib/auth';
import { mutateDatabase, syncDatabase } from '@/lib/db';
import { enforceRateLimit } from '@/lib/rate-limit';
import { errorResponse } from '@/lib/api-error';

// DELETE /api/auth/sessions — revoke every session for the signed-in account.
export async function DELETE(request: NextRequest) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'auth:sessions', 10, 60_000);
  if (limited) return limited;

  try {
    const token = request.cookies.get('session_token')?.value;
    const user = token ? verifySessionToken(token) : null;
    if (!user) {
      return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
    }

    await mutateDatabase(() => {
      revokeAllSessions(user.id);
    });

    const response = NextResponse.json({ success: true });
    response.cookies.delete('session_token');
    return response;
  } catch (error) {
    return errorResponse(error, 'Revoke sessions error');
  }
}
