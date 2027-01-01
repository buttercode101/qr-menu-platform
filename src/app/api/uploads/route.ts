import { NextRequest, NextResponse } from 'next/server';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { join } from 'path';
import { put as blobPut } from '@vercel/blob';
import { syncDatabase } from '@/lib/db';
import { canManageRestaurant, getRestaurantBySlug } from '@/lib/ownership';
import { rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

const MAX_BYTES = 4 * 1024 * 1024;

const TYPES: Record<string, { ext: string; ext2?: string }> = {
  'image/jpeg': { ext: 'jpg' },
  'image/png': { ext: 'png' },
  'image/webp': { ext: 'webp' },
};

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

// GET /api/uploads?file=slug/filename — local-development image server.
// (In production images live on Vercel Blob and are served from its CDN URL.)
export async function GET(request: NextRequest) {
  try {
    const file = request.nextUrl.searchParams.get('file') || '';
    if (!/^[a-z0-9-]+\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(file)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    if (process.env.VERCEL) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const fullPath = join(process.cwd(), 'public', 'uploads', file);
    const data = await readFile(fullPath);
    const type = file.endsWith('.png') ? 'image/png' : file.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    return new NextResponse(new Uint8Array(data), {
      headers: {
        'Content-Type': type,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
}

// POST /api/uploads — owner uploads a dish/logo/cover image. Returns a durable public URL.
export async function POST(request: NextRequest) {
  await syncDatabase();
  const limited = rateLimit(request, 'uploads', 30, 60_000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many uploads — please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfter) } }
    );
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
    const ext = TYPES[sniffed]?.ext || 'jpg';
    const filename = `${crypto.randomUUID()}.${ext}`;

    const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN || (!!process.env.BLOB_STORE_ID && !!process.env.VERCEL);
    if (useBlob) {
      const auth = process.env.BLOB_READ_WRITE_TOKEN
        ? { token: process.env.BLOB_READ_WRITE_TOKEN }
        : { storeId: process.env.BLOB_STORE_ID || '' };
      const blob = await blobPut(`qr-menu/uploads/${slug}/${filename}`, buffer, {
        access: 'public',
        addRandomSuffix: false,
        contentType: sniffed,
        cacheControlMaxAge: 31536000,
        ...auth,
      });
      return NextResponse.json({ url: blob.url });
    }

    // Local development fallback: save into /public/uploads so `next start` serves it.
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
