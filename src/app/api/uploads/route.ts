import { NextRequest, NextResponse } from 'next/server';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { join } from 'path';
import { get as blobGet, put as blobPut } from '@vercel/blob';
import { syncDatabase } from '@/lib/db';
import { canManageRestaurant, getRestaurantBySlug } from '@/lib/ownership';
import { rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

const MAX_BYTES = 4 * 1024 * 1024;

// Is the Blob store in use on Vercel? Mirrors the same auth strategy as the database snapshot.
function blobStoreEnabled(): boolean {
  return !!(process.env.BLOB_READ_WRITE_TOKEN || (process.env.BLOB_STORE_ID && process.env.VERCEL));
}

function blobAuth(): { token: string } | { storeId: string } {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (token) return { token };
  return { storeId: process.env.BLOB_STORE_ID || '' };
}

// Check the real file signature so a renamed script/HTML can never be stored as an image.
function sniffImage(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

function contentTypeFor(file: string): string {
  if (file.endsWith('.png')) return 'image/png';
  if (file.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

// GET /api/uploads?file=slug/filename — local-development image server.
// GET /api/uploads?file=qr-menu/uploads/slug/filename — production proxy for private Blob uploads.
export async function GET(request: NextRequest) {
  try {
    const file = request.nextUrl.searchParams.get('file') || '';
    const isLocal = /^[a-z0-9-]+\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(file);
    const isBlob = /^qr-menu\/uploads\/[a-z0-9-]+\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(file);
    if (!isLocal && !isBlob) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const headers = {
      'Content-Type': contentTypeFor(file),
      'Cache-Control': 'public, max-age=31536000, immutable, s-maxage=31536000',
      'X-Content-Type-Options': 'nosniff',
    };

    if (isBlob) {
      if (!blobStoreEnabled()) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      const res = await blobGet(file, {
        access: 'private',
        useCache: false,
        ...blobAuth(),
      });
      if (!res || !res.stream) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
      }
      return new NextResponse(res.stream, { headers });
    }

    // Local filesystem fallback (development only).
    if (process.env.VERCEL) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const fullPath = join(process.cwd(), 'public', 'uploads', file);
    const data = await readFile(fullPath);
    return new NextResponse(new Uint8Array(data), { headers });
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
}

// POST /api/uploads — owner uploads a dish/cover image. Returns a durable public URL.
export async function POST(request: NextRequest) {
  await syncDatabase();
  const limited = rateLimit(request, 'uploads', 30, 60_000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many uploads — please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfter) } }
    );
  }

  // Reject anonymous uploads before parsing the multipart body.
  if (!request.cookies.get('owner_key')?.value && !request.cookies.get('session_token')?.value) {
    return NextResponse.json({ error: 'You do not have access to this restaurant.' }, { status: 403 });
  }

  try {
    const form = await request.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: 'Upload an image file.' }, { status: 400 });

    const slug = String(form.get('slug') || '').trim();
    if (!slug) return NextResponse.json({ error: 'Missing restaurant.' }, { status: 400 });
    if (!canManageRestaurant(request, getRestaurantBySlug(slug))) {
      return NextResponse.json({ error: 'You do not have access to this restaurant.' }, { status: 403 });
    }

    const file = form.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Choose an image to upload.' }, { status: 400 });
    }
    if (file.size === 0) return NextResponse.json({ error: 'That file is empty.' }, { status: 400 });
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'Images must be 4 MB or smaller.' }, { status: 413 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const sniffed = sniffImage(buffer);
    if (!sniffed) {
      return NextResponse.json(
        { error: 'Only JPG, PNG or WebP images are supported.' },
        { status: 400 }
      );
    }
    const ext = sniffed === 'image/png' ? 'png' : sniffed === 'image/webp' ? 'webp' : 'jpg';
    const filename = `${crypto.randomUUID()}.${ext}`;

    if (blobStoreEnabled()) {
      // The project's Blob store is private-access, so uploads are stored privately and
      // streamed back through this route's GET handler via a stable same-origin URL.
      const pathname = `qr-menu/uploads/${slug}/${filename}`;
      await blobPut(pathname, buffer, {
        access: 'private',
        addRandomSuffix: false,
        contentType: sniffed,
        cacheControlMaxAge: 31536000,
        ...blobAuth(),
      });
      return NextResponse.json({ url: `/api/uploads?file=${encodeURIComponent(pathname)}` });
    }

    // Local development fallback: save into /public/uploads so GET can serve it.
    if (process.env.VERCEL) {
      return NextResponse.json(
        { error: 'Image storage isn’t configured yet. Paste an image URL or pick from the photo library.' },
        { status: 503 }
      );
    }
    const dir = join(process.cwd(), 'public', 'uploads', slug);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, filename), buffer);
    return NextResponse.json({ url: `/api/uploads?file=${encodeURIComponent(`${slug}/${filename}`)}` });
  } catch (error) {
    console.error('Upload failed:', error);
    return NextResponse.json(
      { error: 'Upload failed. Please try again, or paste an image URL.' },
      { status: 500 }
    );
  }
}
