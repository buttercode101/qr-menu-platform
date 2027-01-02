import { NextRequest, NextResponse } from 'next/server';
import { get, getAll, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { verifySessionToken } from '@/lib/auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { restaurantCreateSchema, firstIssue } from '@/lib/validation';
import { ApiError, errorResponse } from '@/lib/api-error';

type RestaurantRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logo_url: string | null;
  hero_image_url: string | null;
  currency: string;
  languages: string;
  primary_language: string;
  google_review_url: string | null;
  accepting_orders: number;
  template: string;
  created_at: string;
  updated_at: string;
};

// GET /api/restaurants - list restaurants belonging to the current owner
// Works both for logged-in users (session cookie) and anonymous guests (owner_key cookie)
export async function GET(request: NextRequest) {
  await syncDatabase();
  try {
    const sessionToken = request.cookies.get('session_token')?.value;
    const ownerKey = request.cookies.get('owner_key')?.value;

    let restaurants: RestaurantRow[] = [];
    const ownerColumns = `id, name, slug, description, address, city, state, zip, phone, email, website, logo_url, hero_image_url, currency, languages, primary_language, google_review_url, accepting_orders, template, created_at, updated_at`;

    if (sessionToken) {
      const user = verifySessionToken(sessionToken);
      if (user) {
        restaurants = getAll<RestaurantRow>(
          `SELECT ${ownerColumns} FROM restaurants WHERE user_id = ? ORDER BY created_at DESC`,
          [user.id]
        );
      }
    }

    if (restaurants.length === 0 && ownerKey) {
      restaurants = getAll<RestaurantRow>(
        `SELECT ${ownerColumns} FROM restaurants
         WHERE owner_key = ? AND (user_id IS NULL OR user_id = '')
         ORDER BY created_at DESC`,
        [ownerKey]
      );
    }

    return NextResponse.json({ restaurants });
  } catch (error) {
    console.error('Error listing restaurants:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

// POST /api/restaurants - create a restaurant (no account required)
export async function POST(request: NextRequest) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'restaurants:create', 10, 60_000);
  if (limited) return limited;

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = restaurantCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
    }
    const { name, description, address, city, phone, currency } = parsed.data;

    const sessionToken = request.cookies.get('session_token')?.value;
    const sessionUser = sessionToken ? verifySessionToken(sessionToken) : null;
    const existingOwnerKey = request.cookies.get('owner_key')?.value || '';

    // Never accept a client-supplied user_id. An account session always owns
    // the restaurant outright (no guest key); guests get a fresh recovery key.
    const ownerKey = sessionUser ? '' : existingOwnerKey || crypto.randomUUID();
    const currencyCode = /^[A-Z]{3}$/.test(String(currency || '').toUpperCase())
      ? String(currency).toUpperCase()
      : 'USD';

    const { id, slug } = await mutateDatabase(() => {
      const restaurantId = crypto.randomUUID();
      const baseSlug = makeSlug(name);
      let candidate = baseSlug;
      let suffix = 2;
      while (get('SELECT id FROM restaurants WHERE slug = ?', [candidate])) {
        candidate = `${baseSlug}-${suffix}`;
        suffix++;
      }

      run(
        `INSERT INTO restaurants (id, name, slug, description, address, city, phone, user_id, owner_key, currency)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          restaurantId,
          name,
          candidate,
          description || null,
          address || null,
          city || null,
          phone || null,
          sessionUser?.id || '',
          ownerKey || null,
          currencyCode,
        ]
      );

      // Every new restaurant starts with a ready-to-fill published menu.
      run(
        `INSERT INTO menus (id, restaurant_id, title, description, is_published) VALUES (?, ?, ?, ?, 1)`,
        [crypto.randomUUID(), restaurantId, 'Main Menu', null]
      );

      return { id: restaurantId, slug: candidate };
    });

    const response = NextResponse.json({ id, name, slug });
    if (ownerKey) {
      response.cookies.set('owner_key', ownerKey, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 365 * 24 * 60 * 60,
        path: '/',
      });
    }
    return response;
  } catch (error) {
    if (error instanceof ApiError) return errorResponse(error, 'Create restaurant error');
    // A concurrent insert could still collide on the unique slug; retry friendly.
    const message = (error as Error)?.message || '';
    if (/UNIQUE constraint failed: restaurants\.slug/i.test(message)) {
      return NextResponse.json({ error: 'That name was just taken — try a slightly different name.' }, { status: 409 });
    }
    return errorResponse(error, 'Create restaurant error');
  }
}

function makeSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'restaurant'
  );
}
