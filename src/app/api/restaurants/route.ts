import { NextRequest, NextResponse } from 'next/server';
import { get, getAll, run, persistDatabase, syncDatabase } from '@/lib/db';
import { verifySessionToken } from '@/lib/auth';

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
  user_id: string;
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
    const ownerColumns = `id, name, slug, description, address, city, state, zip, phone, user_id, email, website, logo_url, hero_image_url, currency, languages, primary_language, google_review_url, accepting_orders, template, created_at, updated_at`;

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
        `SELECT ${ownerColumns} FROM restaurants WHERE owner_key = ? ORDER BY created_at DESC`,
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
  try {
    const body = await request.json();
    const { name, description, address, city, phone, user_id, currency } = body;

    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: 'Restaurant name is required' }, { status: 400 });
    }

    const id = crypto.randomUUID();
    const baseSlug = makeSlug(String(name));
    let slug = baseSlug;
    let suffix = 2;
    while (get('SELECT id FROM restaurants WHERE slug = ?', [slug])) {
      slug = `${baseSlug}-${suffix}`;
      suffix++;
    }

    // Attach to logged-in user if present, otherwise guest owner key
    const sessionToken = request.cookies.get('session_token')?.value;
    const sessionUser = sessionToken ? verifySessionToken(sessionToken) : null;
    let ownerKey = request.cookies.get('owner_key')?.value || '';
    if (!ownerKey) {
      ownerKey = crypto.randomUUID();
    }

    const finalUserId = sessionUser?.id || (typeof user_id === 'string' && user_id.length > 0 ? user_id : '');

    const currencyCode = /^[A-Z]{3}$/.test(String(currency || '').toUpperCase()) ? String(currency).toUpperCase().slice(0, 3) : 'USD';

    run(
      `INSERT INTO restaurants (id, name, slug, description, address, city, phone, user_id, owner_key, currency)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, name, slug, description || null, address || null, city || null, phone || null, finalUserId, ownerKey, currencyCode]
    );

    // Every new restaurant starts with a ready-to-fill menu so the editor works immediately
    run(
      `INSERT INTO menus (id, restaurant_id, title, description, is_published) VALUES (?, ?, ?, ?, 1)`,
      [crypto.randomUUID(), id, 'Main Menu', null]
    );

    await persistDatabase();
    const response = NextResponse.json({ id, name, slug });
    response.cookies.set('owner_key', ownerKey, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 365 * 24 * 60 * 60,
      path: '/',
    });
    return response;
  } catch (error) {
    console.error('Error creating restaurant:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

function makeSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'restaurant';
}