import { NextResponse } from 'next/server';
import { existsSync, statSync } from 'fs';
import { list } from '@vercel/blob';
import { getAll, syncDatabase } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  await syncDatabase();
  const dbPath = process.env.DB_PATH || (process.env.VERCEL ? '/tmp/qr-menu.db' : 'dev.db');

  let restaurants = -1;
  let dbError: string | null = null;
  try {
    restaurants = getAll<{ id: string }>('SELECT id FROM restaurants').length;
  } catch (err) {
    dbError = String((err as Error).message || err).slice(0, 160);
  }

  const diagnostics: Record<string, unknown> = {
    ok: !dbError,
    vercel: !!process.env.VERCEL,
    region: process.env.VERCEL_REGION || null,
    hasOidc: !!process.env.VERCEL_OIDC_TOKEN,
    hasBlobStore: !!process.env.BLOB_STORE_ID,
    hasBlobToken: !!process.env.BLOB_READ_WRITE_TOKEN,
    dbExists: existsSync(dbPath),
    dbSize: existsSync(dbPath) ? statSync(dbPath).size : 0,
    restaurants,
    dbError,
  };

  try {
    const blobs = await list({ prefix: 'qr-menu/' });
    diagnostics.blobs = blobs.blobs.map(b => ({
      pathname: b.pathname,
      size: b.size,
      uploadedAt: b.uploadedAt,
    }));
  } catch (err) {
    diagnostics.blobListError = String((err as Error).message || err).slice(0, 200);
  }

  return NextResponse.json(diagnostics, { status: dbError ? 503 : 200 });
}
