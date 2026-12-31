import { NextRequest, NextResponse } from 'next/server';
import { get } from './db';
import { verifySessionToken } from './auth';

export type OwnerRow = {
  id: string;
  user_id?: string | null;
  owner_key?: string | null;
};

/**
 * True when the request carries either a session for the restaurant's account
 * or the guest `owner_key` cookie issued when the restaurant was created.
 */
export function canManageRestaurant(request: NextRequest, restaurant: OwnerRow | null | undefined): boolean {
  if (!restaurant) return false;

  const sessionToken = request.cookies.get('session_token')?.value;
  if (sessionToken && restaurant.user_id) {
    const user = verifySessionToken(sessionToken);
    if (user && user.id === restaurant.user_id) return true;
  }

  const ownerKey = request.cookies.get('owner_key')?.value;
  if (ownerKey && restaurant.owner_key && ownerKey === restaurant.owner_key) return true;

  return false;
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
