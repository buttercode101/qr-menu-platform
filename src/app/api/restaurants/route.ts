import { NextRequest, NextResponse } from 'next/server';
import { get, run } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const { name, description, address, city, phone, user_id } = await request.json();
    
    if (!name) {
      return NextResponse.json({ error: 'Restaurant name is required' }, { status: 400 });
    }
    
    const id = crypto.randomUUID();
    const slug = makeSlug(name);
    
    run(
      `INSERT INTO restaurants (id, name, slug, description, address, city, phone, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, name, slug, description || null, address || null, city || null, phone || null, user_id || '']
    );
    
    return NextResponse.json({ id, name, slug, menu_id: crypto.randomUUID() });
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