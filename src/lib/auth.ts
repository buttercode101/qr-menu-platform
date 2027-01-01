import { createHash, scryptSync, randomBytes } from 'crypto';
import { get, run } from './db';

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
}

// Hash a password using scrypt (sync, called once at signup).
// Stores as scrypt$salt$hash so existing SHA-256+password_logins can still verify.
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 }); // OWASP-recommended params
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

// Verify a password — supports legacy salt:sha256hash format for backward compatibility.
// Returns true only if the hash is well-formed and the password matches.
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!stored || typeof stored !== 'string') return false;

  // Legacy format: salt:sha256hash (32 hex + colon + 64 hex)
  const HEX32 = '[0-9a-f]{32}';
  const HEX64 = '[0-9a-f]{64}';
  const LEGACY_REGEX = new RegExp(`^${HEX32}:${HEX64}$`, 'i');
  if (stored.match(LEGACY_REGEX)) {
    const [saltHex, hashHex] = stored.split(':');
    const candidateHash = createHash('sha256').update(saltHex + password).digest('hex');
    const a = Buffer.from(hashHex, 'hex');
    const b = Buffer.from(candidateHash, 'hex');
    if (a.length !== b.length) return false;
    let result = 0;
    for (let i = 0; i < a.length; i++) result |= a[i] ^ b[i];
    return result === 0;
  }

  // scrypt format: scrypt$salt$hash
  const parts = stored.split('$');
  if (parts.length === 3 && parts[0] === 'scrypt') {
    const [, saltHex, hashHex] = parts;
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    if (expected.length !== 32) return false;
    try {
      const derived = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
      if (derived.length !== expected.length) return false;
      let result = 0;
      for (let i = 0; i < derived.length; i++) result |= derived[i] ^ expected[i];
      return result === 0;
    } catch {
      return false;
    }
  }

  return false;
}

// Re-hash a legacy password with scrypt. Safe to call on every successful legacy login.
export async function rehashPassword(userId: string, password: string): Promise<void> {
  try {
    const hash = hashPassword(password);
    run('UPDATE users SET password_hash = ?, updated_at = datetime(\'now\') WHERE id = ?', [
      hash,
      userId,
    ]);
  } catch {
    // Non-fatal — the login still succeeded; skip rehash silently.
  }
}

// Create a session token
export function createSessionToken(userId: string): string {
  const token = randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  // Store session in DB
  run(
    `INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`,
    [token, userId, expires.toISOString()]
  );

  return token;
}

// Verify a session token
export function verifySessionToken(token: string): SessionUser | null {
  const session = get<{ token: string; user_id: string; expires_at: string }>(
    'SELECT * FROM sessions WHERE token = ?',
    [token]
  );

  if (!session) return null;
  if (new Date(session.expires_at) < new Date()) {
    // Session expired, delete it
    run('DELETE FROM sessions WHERE token = ?', [token]);
    return null;
  }

  const user = get<{ id: string; email: string; name: string | null; image_url: string | null }>(
    'SELECT * FROM users WHERE id = ?',
    [session.user_id]
  );

  if (!user) return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    image: user.image_url,
  };
}

// Destroy a session
export function destroySession(token: string): void {
  run('DELETE FROM sessions WHERE token = ?', [token]);
}

// Get current user from request cookies
export function getCurrentUser(): SessionUser | null {
  return null; // Will be implemented with Next.js cookies() API
}