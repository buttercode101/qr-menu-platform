// Lightweight in-memory fixed-window rate limiter for public write endpoints.
// Serverless instances are ephemeral, but this still stops bursts, double-submits
// and accidental loops from a single client without any external dependency.

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
let lastSweep = 0;

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const real = request.headers.get('x-real-ip');
  if (real) return real.trim();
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
 * One-shot guard: returns a 429 Response when the client is over the limit.
 * Returns null when the request may proceed. Call before doing any work.
 */
export function rateLimited(request: Request, scope: string, limit = 20, windowMs = 60_000): Response | null {
  const result = rateLimit(request, scope, limit, windowMs);
  if (result.ok) return null;
  return tooMany(result.retryAfter);
}
