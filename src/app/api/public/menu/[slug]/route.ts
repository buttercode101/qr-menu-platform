import { NextRequest, NextResponse } from 'next/server';
import { get, getAll, run, syncDatabase } from '@/lib/db';

// GET /api/public/menu/[slug] — one request, everything the customer menu needs.
// Never exposes owner credentials; includes currency, languages and ordering state.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  try {
    const { slug } = await params;
    const restaurant = get<{
      id: string;
      name: string;
      slug: string;
      description: string | null;
      address: string | null;
      city: string | null;
      state: string | null;
      zip: string | null;
      phone: string | null;
      website: string | null;
      logo_url: string | null;
      hero_image_url: string | null;
      currency: string | null;
      languages: string | null;
      primary_language: string | null;
      google_review_url: string | null;
      accepting_orders: number | null;
      template: string | null;
    }>(
      `SELECT id, name, slug, description, address, city, state, zip, phone, website,
              logo_url, hero_image_url, currency, languages, primary_language,
              google_review_url, accepting_orders, template
       FROM restaurants WHERE slug = ?`,
      [slug]
    );
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const menus = getAll<{
      id: string;
      title: string;
      description: string | null;
      is_published: number;
      created_at: string;
    }>(
      `SELECT id, title, description, is_published, created_at
       FROM menus WHERE restaurant_id = ? ORDER BY created_at ASC`,
      [restaurant.id]
    );

    const fullMenus = menus.map(menu => {
      const categories = getAll(
        `SELECT id, name, description, sort_order
         FROM categories WHERE menu_id = ? ORDER BY sort_order ASC, created_at ASC`,
        [menu.id]
      );
      const items = getAll(
        `SELECT id, menu_id, category_id, name, description, price, photo_url,
                is_available, is_featured, allergens, dietary_tags, translations, sort_order
         FROM items WHERE menu_id = ? ORDER BY sort_order ASC, created_at ASC`,
        [menu.id]
      );
      return { ...menu, categories, items };
    });

    // Lightweight menu-view analytics (persisted with the next write — no extra blob upload)
    try {
      run(
        `INSERT INTO analytics_events (id, restaurant_id, type, data) VALUES (?, ?, 'menu_view', ?)`,
        [crypto.randomUUID(), restaurant.id, JSON.stringify({ mode: request.nextUrl.searchParams.get('mode') || 'unified' })]
      );
    } catch {
      // analytics must never break the menu
    }

    return NextResponse.json({
      restaurant: {
        ...restaurant,
        currency: restaurant.currency || 'USD',
        languages: restaurant.languages || '["en"]',
        primary_language: restaurant.primary_language || 'en',
        accepting_orders: restaurant.accepting_orders === 0 ? 0 : 1,
        template: restaurant.template || 'glass',
      },
      menus: fullMenus,
    });
  } catch (error) {
    console.error('Error loading public menu:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
