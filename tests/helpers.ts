import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NextRequest } from 'next/server';

export const BASE = 'http://localhost';

/** Configure an isolated SQLite file for this test file. Must run before importing app modules. */
export function setupTestDb(label: string): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), `qr-menu-test-${label}-`));
  process.env.DB_PATH = join(dir, 'test.db');
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.BLOB_STORE_ID;
  delete process.env.VERCEL;
  delete process.env.NEXT_PHASE;
  return {
    dir,
    cleanup: () => {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    },
  };
}

let ipSeq = 0;
export function nextIp(): string {
  ipSeq += 1;
  return `10.${(ipSeq >> 16) & 255}.${(ipSeq >> 8) & 255}.${ipSeq & 255}`;
}

type ReqOptions = {
  method?: string;
  body?: unknown;
  rawBody?: string;
  form?: FormData;
  cookie?: string;
  ip?: string;
  headers?: Record<string, string>;
};

export function makeRequest(path: string, opts: ReqOptions = {}): NextRequest {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  if (opts.cookie) headers.cookie = opts.cookie;
  headers['x-forwarded-for'] = opts.ip || nextIp();
  let body: BodyInit | undefined;
  if (opts.form) {
    body = opts.form;
  } else if (opts.rawBody !== undefined) {
    headers['content-type'] = 'application/json';
    body = opts.rawBody;
  } else if (opts.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  return new NextRequest(`${BASE}${path}`, {
    method: opts.method || 'GET',
    headers,
    body,
  });
}

export function setCookies(res: Response): string[] {
  const h = res.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof h.getSetCookie === 'function') return h.getSetCookie();
  const raw = h.get('set-cookie');
  return raw ? [raw] : [];
}

export function cookieValue(res: Response, name: string): string | null {
  for (const c of setCookies(res)) {
    const first = c.split(';')[0];
    const idx = first.indexOf('=');
    if (idx > 0 && first.slice(0, idx) === name) {
      const value = first.slice(idx + 1);
      return value || null;
    }
  }
  return null;
}

export function cookieHeaderFromResponse(res: Response): string {
  return setCookies(res)
    .map(c => c.split(';')[0])
    .filter(Boolean)
    .join('; ');
}

export function cookieHeader(pairs: Record<string, string | null | undefined>): string {
  return Object.entries(pairs)
    .filter(([, v]) => typeof v === 'string' && v.length > 0)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

export async function jsonBody<T = Record<string, unknown>>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

export async function createGuestRestaurant(name: string, opts: { ip?: string; cookie?: string } = {}) {
  const { POST } = await import('../src/app/api/restaurants/route');
  const res = await POST(
    makeRequest('/api/restaurants', {
      method: 'POST',
      body: { name, city: 'Austin', currency: 'USD' },
      ip: opts.ip,
      cookie: opts.cookie,
    })
  );
  const data = await jsonBody<{ id: string; slug: string; name: string; error?: string }>(res);
  const ownerKey = cookieValue(res, 'owner_key');
  return {
    res,
    data,
    id: data.id,
    slug: data.slug,
    ownerKey,
    cookie: cookieHeader({ owner_key: ownerKey }),
  };
}

export async function getMenus(slug: string, cookie: string) {
  const { GET } = await import('../src/app/api/restaurants/[slug]/menus/route');
  const res = await GET(makeRequest(`/api/restaurants/${slug}/menus`, { cookie }), {
    params: Promise.resolve({ slug }),
  });
  const data = await jsonBody<{ menus: { id: string; title: string; is_published: number }[]; error?: string }>(res);
  return { res, data, menuId: data.menus?.[0]?.id };
}

export async function createCategory(menuId: string, name: string, cookie: string) {
  const { POST } = await import('../src/app/api/menus/[menuId]/categories/route');
  const res = await POST(
    makeRequest(`/api/menus/${menuId}/categories`, {
      method: 'POST',
      body: { name, description: null },
      cookie,
    }),
    { params: Promise.resolve({ menuId }) }
  );
  return { res, data: await jsonBody<{ id: string; error?: string }>(res) };
}

export async function createItem(
  menuId: string,
  item: {
    name: string;
    price: number;
    description?: string;
    category_id?: string;
    is_available?: boolean;
    photo_url?: string;
  },
  cookie: string
) {
  const { POST } = await import('../src/app/api/menus/[menuId]/items/route');
  const res = await POST(
    makeRequest(`/api/menus/${menuId}/items`, {
      method: 'POST',
      body: item,
      cookie,
    }),
    { params: Promise.resolve({ menuId }) }
  );
  return { res, data: await jsonBody<{ id: string; name: string; price: number; error?: string }>(res) };
}

export async function dbModule() {
  return import('../src/lib/db');
}
