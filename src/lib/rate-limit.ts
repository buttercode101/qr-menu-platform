// Two-layer rate limiter:
// 1. Fast in-memory fixed window (stops bursts on the current instance).
// 2. Durable counters stored in the shared SQLite snapshot (survive cold starts
//    and coordinate limits across serverless instances via optimistic locking).
import { get, run, mutateDatabase } from './db';

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
let lastSweep = 0;

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim().slice(0, 100);
  const real = request.headers.get('x-real-ip');
  if (real) return real.trim().slice(0, 100);
  return 'unknown';
}

export function rateLimit(
  request: Request,
  scope: string,
  limit = 20,
  windowMs = 60_000
): { ok: true } | { ok: false; retryAfter: number } {
  const now = Date.now();
  if (now - lastSweep > 60_000) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
    lastSweep = now;
  }

  const key = `${scope}:${clientIp(request)}`;
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  if (bucket.count >= limit) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  bucket.count += 1;
  return { ok: true };
}

export function tooMany(retryAfter: number) {
  return new Response(
    JSON.stringify({ error: 'Too many requests — please wait a moment and try again.' }),
    {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': String(retryAfter),
      },
    }
  );
}

/**
 * One-shot in-memory guard: returns a 429 Response when the client is over the
 * limit, otherwise null. Prefer `enforceRateLimit` in async route handlers.
 */
export function rateLimited(request: Request, scope: string, limit = 20, windowMs = 60_000): Response | null {
  const result = rateLimit(request, scope, limit, windowMs);
  if (result.ok) return null;
  return tooMany(result.retryAfter);
}

/**
 * Shared, persistent rate limit check. Returns a 429 Response when the client
 * has exceeded the limit, otherwise null. The durable counter is updated
 * atomically through the database mutation pipeline.
 */
export async function enforceRateLimit(
  request: Request,
  scope: string,
  limit = 20,
  windowMs = 60_000
): Promise<Response | null> {
  const memory = rateLimit(request, scope, limit, windowMs);
  if (!memory.ok) return tooMany(memory.retryAfter);

  const key = clientIp(request);
  try {
    const result = await mutateDatabase(() => {
      const now = Date.now();
      const row = get<{ hits: number; reset_at: number }>(
        'SELECT hits, reset_at FROM rate_limit_hits WHERE scope = ? AND bucket_key = ?',
        [scope, key]
      );
      if (!row || row.reset_at <= now) {
        run(
          `INSERT INTO rate_limit_hits (scope, bucket_key, hits, reset_at) VALUES (?, ?, 1, ?)
           ON CONFLICT(scope, bucket_key) DO UPDATE SET hits = 1, reset_at = excluded.reset_at`,
          [scope, key, now + windowMs]
        );
        run('DELETE FROM rate_limit_hits WHERE reset_at <= ?', [now]);
        return { ok: true as const };
      }
      if (row.hits >= limit) {
        return { ok: false as const, retryAfter: Math.max(1, Math.ceil((row.reset_at - now) / 1000)) };
      }
      run('UPDATE rate_limit_hits SET hits = hits + 1 WHERE scope = ? AND bucket_key = ?', [scope, key]);
      return { ok: true as const };
    });
    if (!result.ok) return tooMany(result.retryAfter);
    return null;
  } catch (error) {
    // If the shared store is unavailable, the route's own persistence will
    // surface the failure. Keep the in-memory protection in place.
    console.error('Durable rate limit check failed:', (error as Error)?.message || error);
    return null;
  }
}
