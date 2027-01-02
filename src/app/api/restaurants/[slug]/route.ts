import { NextRequest, NextResponse } from 'next/server';
import { get, run, mutateDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, forbidden } from '@/lib/ownership';
import { isTemplateId } from '@/lib/templates';
import { ApiError, errorResponse } from '@/lib/api-error';
import { enforceRateLimit } from '@/lib/rate-limit';

// Public restaurant profile columns — never exposes owner credentials/user_id/owner_key.
const PUBLIC_COLUMNS = `id, name, slug, description, address, city, state, zip, phone, email, website, logo_url, hero_image_url, currency, languages, primary_language, google_review_url, accepting_orders, template, created_at, updated_at`;
const CURRENCY_CODES = ['USD','EUR','GBP','CAD','AUD','INR','AED','SAR','QAR','PKR','BDT','JPY','CNY','KRW','SGD','MYR','IDR','TRY','BRL','MXN','NGN','ZAR','KES','EGP','CHF','SEK','NZD'];
const LANG_CODES = ['en','es','fr','de','it','pt','ar','zh','ja','hi','tr','nl'];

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

// GET /api/restaurants/[slug] - public restaurant profile (never exposes owner credentials)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  const { slug } = await params;

  try {
    const restaurant = get<RestaurantRow>(
      `SELECT ${PUBLIC_COLUMNS} FROM restaurants WHERE slug = ?`,
      [slug]
    );
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }
    return NextResponse.json({ restaurant });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

// PATCH /api/restaurants/[slug] - update owner-managed profile fields
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'restaurants:update', 60, 60_000);
  if (limited) return limited;
  try {
    const { slug } = await params;
    const body = await request.json().catch(() => ({}));

    const restaurant = await mutateDatabase(() => {
      const ownerRow = get<{ id: string; user_id: string | null; owner_key: string | null }>(
        'SELECT id, user_id, owner_key FROM restaurants WHERE slug = ?',
        [slug]
      );
      if (!ownerRow) throw new ApiError(404, 'Restaurant not found');
      if (!canManageRestaurant(request, ownerRow)) return forbidden();

      const allowed = ['name', 'description', 'address', 'city', 'state', 'zip', 'phone', 'email', 'website', 'currency', 'google_review_url', 'logo_url', 'hero_image_url'] as const;
      const fields: string[] = [];
      const values: unknown[] = [];

      for (const key of allowed) {
        if (body[key] !== undefined) {
          let value = typeof body[key] === 'string' ? body[key].trim() : body[key];
          if (key === 'name' && !value) {
            throw new ApiError(400, 'Restaurant name is required');
          }
          if (key === 'currency') {
            value = String(value || 'USD').toUpperCase();
            if (!CURRENCY_CODES.includes(value as string)) {
              throw new ApiError(400, 'Unsupported currency');
            }
          }
          if (key === 'google_review_url' && value) {
            const url = String(value);
            if (!/^https?:\/\//i.test(url)) {
              throw new ApiError(400, 'Google review URL must start with http:// or https://');
            }
            value = url.slice(0, 500);
          }
          if ((key === 'logo_url' || key === 'hero_image_url') && value) {
            const url = String(value);
            if (!/^https?:\/\//i.test(url) && !url.startsWith('/')) {
              throw new ApiError(400, 'Image URL must start with http://, https:// or /');
            }
            value = url.slice(0, 800);
          }
          if (key !== 'name' && value === '') value = null;
          fields.push(`${key} = ?`);
          values.push(value);
        }
      }

      // Menu languages: ordered list of supported language codes (first = primary)
      if (body.languages !== undefined) {
        let list: string[] = [];
        try {
          list = Array.isArray(body.languages) ? body.languages.map(String) : JSON.parse(String(body.languages || '[]')).map(String);
        } catch {
          list = [];
        }
        const langs = list.filter((c, i) => LANG_CODES.includes(c) && list.indexOf(c) === i);
        if (langs.length === 0) langs.push('en');
        fields.push('languages = ?', 'primary_language = ?');
        values.push(JSON.stringify(langs), langs[0]);
      }

      if (body.accepting_orders !== undefined) {
        fields.push('accepting_orders = ?');
        values.push(body.accepting_orders ? 1 : 0);
      }

      if (body.template !== undefined) {
        if (!isTemplateId(body.template)) {
          throw new ApiError(400, 'Unknown menu design template');
        }
        fields.push('template = ?');
        values.push(body.template);
      }

      if (fields.length === 0) {
        throw new ApiError(400, 'Nothing to update');
      }

      fields.push("updated_at = datetime('now')");
      run(`UPDATE restaurants SET ${fields.join(', ')} WHERE id = ?`, [...values, ownerRow.id]);

      const updated = get<RestaurantRow>(`SELECT ${PUBLIC_COLUMNS} FROM restaurants WHERE id = ?`, [ownerRow.id]);
      if (!updated) throw new ApiError(404, 'Restaurant not found');
      return updated;
    });

    if (restaurant instanceof NextResponse) return restaurant;
    return NextResponse.json({ restaurant });
  } catch (error) {
    return errorResponse(error, 'Update restaurant error');
  }
}
