import { NextRequest, NextResponse } from 'next/server';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { join } from 'path';
import { get as blobGet, put as blobPut } from '@vercel/blob';
import { syncDatabase } from '@/lib/db';
import { canManageRestaurant, getRestaurantBySlug } from '@/lib/ownership';
import { enforceRateLimit } from '@/lib/rate-limit';
import { validateImage, ImageValidationError } from '@/lib/image-validation';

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
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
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
  const limited = await enforceRateLimit(request, 'uploads', 30, 60_000);
  if (limited) return limited;

  // Reject anonymous uploads before parsing the multipart body.
  if (!request.cookies.get('owner_key')?.value && !request.cookies.get('session_token')?.value) {
    return NextResponse.json({ error: 'You do not have access to this restaurant.' }, { status: 403 });
  }

  try {
    const form = await request.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: 'Upload an image file.' }, { status: 400 });

    const slug = String(form.get('slug') || '').trim();
    if (!slug || !/^[a-z0-9-]{1,60}$/.test(slug)) {
      return NextResponse.json({ error: 'Missing restaurant.' }, { status: 400 });
    }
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
    let validated;
    try {
      validated = validateImage(buffer);
    } catch (err) {
      if (err instanceof ImageValidationError) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
      throw err;
    }
    const ext = validated.mime === 'image/png' ? 'png' : validated.mime === 'image/webp' ? 'webp' : 'jpg';
    const filename = `${crypto.randomUUID()}.${ext}`;

    if (blobStoreEnabled()) {
      // The project's Blob store is private-access, so uploads are stored privately and
      // streamed back through this route's GET handler via a stable same-origin URL.
      const pathname = `qr-menu/uploads/${slug}/${filename}`;
      await blobPut(pathname, buffer, {
        access: 'private',
        addRandomSuffix: false,
        contentType: validated.mime,
        cacheControlMaxAge: 31536000,
        ...blobAuth(),
      });
      return NextResponse.json({
        url: `/api/uploads?file=${encodeURIComponent(pathname)}`,
        width: validated.width,
        height: validated.height,
      });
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
    return NextResponse.json({
      url: `/api/uploads?file=${encodeURIComponent(`${slug}/${filename}`)}`,
      width: validated.width,
      height: validated.height,
    });
  } catch (error) {
    console.error('Upload failed:', error);
    return NextResponse.json(
      { error: 'Upload failed. Please try again, or paste an image URL.' },
      { status: 500 }
    );
  }
}
