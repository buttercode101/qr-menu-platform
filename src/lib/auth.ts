import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { get, run } from './db';

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
}

// Hash a password using scrypt
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = createHash('sha256').update(salt + password).digest('hex');
  return `${salt}:${hash}`;
}

// Verify a password
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  const candidateHash = createHash('sha256').update(salt + password).digest('hex');
  return timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(candidateHash, 'hex'));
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