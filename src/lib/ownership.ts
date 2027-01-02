import { timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { get, run } from './db';
import { verifySessionToken } from './auth';

export type OwnerRow = {
  id: string;
  user_id?: string | null;
  owner_key?: string | null;
};

function keysMatch(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch {
    return false;
  }
}

/** An unclaimed guest restaurant has no account owner and a live recovery key. */
export function isUnclaimedGuest(restaurant: OwnerRow | null | undefined): boolean {
  return !!restaurant && !restaurant.user_id;
}

/**
 * Ownership lifecycle:
 * - Unclaimed guest restaurant: manageable with either a matching account
 *   session (not possible yet) or its live guest recovery key.
 * - Account-owned restaurant: manageable only through a verified session for
 *   the owning account. The guest recovery key is revoked (`owner_key = NULL`)
 *   the moment the restaurant is claimed, so copied recovery links stop working
 *   and can never reassign the restaurant.
 */
export function canManageRestaurant(request: NextRequest, restaurant: OwnerRow | null | undefined): boolean {
  if (!restaurant) return false;

  const sessionToken = request.cookies.get('session_token')?.value;
  if (sessionToken && restaurant.user_id) {
    const user = verifySessionToken(sessionToken);
    if (user && user.id === restaurant.user_id) return true;
  }

  // Guest credentials only apply while the restaurant is unclaimed.
  if (!restaurant.user_id) {
    const ownerKey = request.cookies.get('owner_key')?.value;
    if (ownerKey && restaurant.owner_key && keysMatch(ownerKey, restaurant.owner_key)) return true;
  }

  return false;
}

/**
 * Claim all unclaimed guest restaurants tied to a recovery key for an account.
 * Must be called inside mutateDatabase(). Revokes the guest key atomically and
 * never reassigns a restaurant that already belongs to another account.
 */
export function claimGuestRestaurants(userId: string, ownerKey: string | undefined | null): number {
  if (!ownerKey || ownerKey.length < 16) return 0;
  const result = run(
    `UPDATE restaurants
     SET user_id = ?, owner_key = NULL, claimed_at = datetime('now')
     WHERE owner_key = ? AND (user_id IS NULL OR user_id = '')`,
    [userId, ownerKey]
  );
  return result.changes;
}

export function getRestaurantBySlug(slug: string): OwnerRow | undefined {
  return get<OwnerRow>('SELECT id, user_id, owner_key FROM restaurants WHERE slug = ?', [slug]);
}

export function getRestaurantByMenuId(menuId: string): OwnerRow | undefined {
  return get<OwnerRow>(
    `SELECT r.id, r.user_id, r.owner_key
     FROM menus m JOIN restaurants r ON r.id = m.restaurant_id
     WHERE m.id = ?`,
    [menuId]
  );
}

/** Standard 403 used by owner-only API routes. */
export function forbidden() {
  return NextResponse.json(
    { error: 'You do not have access to this restaurant. Try opening it from the dashboard.' },
    { status: 403 }
  );
}

export function unauthorized() {
  return NextResponse.json({ error: 'Not authorized' }, { status: 401 });
}
