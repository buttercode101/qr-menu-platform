import { NextRequest, NextResponse } from 'next/server';
import { get, run, getAll, mutateDatabase, syncDatabase } from '@/lib/db';
import { canManageRestaurant, getRestaurantByMenuId } from '@/lib/ownership';
import { ApiError, errorResponse } from '@/lib/api-error';
import { enforceRateLimit } from '@/lib/rate-limit';

type IncomingItem = {
  name?: unknown;
  description?: unknown;
  price?: unknown;
  dietary_tags?: unknown;
  allergens?: unknown;
  is_featured?: unknown;
  photo_url?: unknown;
};
type IncomingCategory = { name?: unknown; items?: IncomingItem[] };
type ImportMode = 'add' | 'update' | 'replace';

type PreparedItem = {
  name: string;
  description: string | null;
  descriptionProvided: boolean;
  price: number;
  photoUrl: string | null;
  photoProvided: boolean;
  allergens: string[];
  allergensProvided: boolean;
  dietary: string[];
  dietaryProvided: boolean;
  isFeatured: number;
  featuredProvided: boolean;
};

type ExistingItemRow = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  photo_url: string | null;
  allergens: string | null;
  dietary_tags: string | null;
  is_featured: number;
  category_id: string | null;
};

type PlannedItem = {
  action: 'create' | 'update';
  item: PreparedItem;
  existing?: ExistingItemRow;
};

type PlannedCategory = {
  name: string;
  existingId: string | null;
  items: PlannedItem[];
};

type ImportPlan = {
  categories: PlannedCategory[];
  duplicates: { name: string; category: string }[];
  invalid: { name: string; category: string }[];
  itemsToCreate: number;
  itemsToUpdate: number;
  categoriesToCreate: number;
  categoriesReused: number;
  changes: { action: 'create' | 'update'; name: string; category: string; price: number }[];
};

function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function parsePrice(raw: unknown): number | null {
  let value: number;
  if (typeof raw === 'number') {
    value = raw;
  } else if (typeof raw === 'string') {
    let cleaned = raw
      .trim()
      .replace(/[A-Za-z]+\.?/g, '')
      .replace(/[^\d.,-]/g, '');
    if (!cleaned) return null;
    if (cleaned.includes(',') && cleaned.includes('.')) {
      // Whichever separator comes last is the decimal separator.
      if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
        cleaned = cleaned.replace(/\./g, '').replace(',', '.');
      } else {
        cleaned = cleaned.replace(/,/g, '');
      }
    } else if (cleaned.includes(',')) {
      const parts = cleaned.split(',');
      if (parts.length > 2) cleaned = parts.join('');
      else if (parts[1]?.length === 3 && parts[0].length <= 3) cleaned = parts.join(''); // 1,250 = thousands
      else cleaned = cleaned.replace(',', '.'); // 12,50 = decimal
    } else if ((cleaned.match(/\./g) || []).length > 1) {
      const parts = cleaned.split('.');
      if (parts[parts.length - 1]?.length === 3) cleaned = parts.join(''); // 1.250.000 = thousands
      else cleaned = parts.slice(0, -1).join('') + '.' + parts[parts.length - 1];
    }
    value = Number(cleaned);
  } else {
    return null;
  }
  if (!Number.isFinite(value) || value < 0 || value > 1_000_000) return null;
  return Math.round(value * 100) / 100;
}

function buildPlan(
  menuId: string,
  incoming: IncomingCategory[],
  mode: ImportMode,
  skipDuplicates: boolean
): ImportPlan {
  const existingCategories =
    mode === 'replace'
      ? []
      : getAll<{ id: string; name: string; sort_order: number }>(
          'SELECT id, name, sort_order FROM categories WHERE menu_id = ? ORDER BY sort_order ASC, created_at ASC',
          [menuId]
        );
  const categoryMap = new Map<string, { id: string; name: string }>();
  for (const row of existingCategories) {
    const key = normalizeName(row.name);
    if (key && !categoryMap.has(key)) categoryMap.set(key, { id: row.id, name: row.name });
  }

  const existingItems =
    mode === 'replace'
      ? []
      : getAll<ExistingItemRow>(
          `SELECT id, name, description, price, photo_url, allergens, dietary_tags, is_featured, category_id
           FROM items WHERE menu_id = ? ORDER BY sort_order ASC, created_at ASC`,
          [menuId]
        );
  const itemMap = new Map<string, ExistingItemRow>();
  for (const row of existingItems) {
    const key = normalizeName(row.name);
    if (key && !itemMap.has(key)) itemMap.set(key, row);
  }

  const duplicates: { name: string; category: string }[] = [];
  const invalid: { name: string; category: string }[] = [];
  const seenItemKeys = new Set<string>();
  const plannedCategories = new Map<string, PlannedCategory>();
  const categoryOrder: PlannedCategory[] = [];

  for (const cat of incoming) {
    const catName = typeof cat.name === 'string' ? cat.name.trim().slice(0, 80) : '';
    const catItems = Array.isArray(cat.items) ? cat.items : [];
    if (!catName || catItems.length === 0) continue;
    const catKey = normalizeName(catName);

    let target = plannedCategories.get(catKey);
    if (!target) {
      const existingCat = mode === 'replace' ? undefined : categoryMap.get(catKey);
      target = { name: existingCat?.name || catName, existingId: existingCat?.id ?? null, items: [] };
      plannedCategories.set(catKey, target);
      categoryOrder.push(target);
    }

    for (const raw of catItems) {
      const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 120) : '';
      const price = parsePrice(raw.price);
      if (!name || price === null) {
        if (name) invalid.push({ name, category: catName });
        continue;
      }
      const key = normalizeName(name);

      if (mode === 'add') {
        if (skipDuplicates && (itemMap.has(key) || seenItemKeys.has(key))) {
          duplicates.push({ name, category: catName });
          continue;
        }
        seenItemKeys.add(key);
      } else if (mode === 'update') {
        if (seenItemKeys.has(key)) {
          duplicates.push({ name, category: catName });
          continue;
        }
        seenItemKeys.add(key);
      } else {
        // Replace: collapse exact duplicate rows within the incoming batch.
        if (seenItemKeys.has(key)) {
          duplicates.push({ name, category: catName });
          continue;
        }
        seenItemKeys.add(key);
      }

      const descriptionRaw = typeof raw.description === 'string' ? raw.description.trim().slice(0, 600) : '';
      const photoRaw = typeof raw.photo_url === 'string' ? raw.photo_url.trim() : '';
      let photoUrl: string | null = null;
      if (photoRaw && (/^https?:\/\//i.test(photoRaw) || photoRaw.startsWith('/'))) {
        photoUrl = photoRaw.slice(0, 800);
      }
      const dietary = Array.isArray(raw.dietary_tags)
        ? raw.dietary_tags.map(String).filter(Boolean).slice(0, 10)
        : [];
      const allergens = Array.isArray(raw.allergens)
        ? raw.allergens.map(String).filter(Boolean).slice(0, 20)
        : [];

      const prepared: PreparedItem = {
        name,
        description: descriptionRaw ? descriptionRaw : null,
        descriptionProvided: !!descriptionRaw,
        price,
        photoUrl,
        photoProvided: !!photoUrl,
        allergens,
        allergensProvided: allergens.length > 0,
        dietary,
        dietaryProvided: dietary.length > 0,
        isFeatured: raw.is_featured ? 1 : 0,
        featuredProvided: raw.is_featured !== undefined,
      };

      const existing = mode === 'update' ? itemMap.get(key) : undefined;
      target.items.push({ action: existing ? 'update' : 'create', item: prepared, existing });
    }
  }

  const categories = categoryOrder.filter(cat => cat.items.length > 0);
  const changes: ImportPlan['changes'] = [];
  let itemsToCreate = 0;
  let itemsToUpdate = 0;
  let categoriesToCreate = 0;
  let categoriesReused = 0;

  for (const cat of categories) {
    if (cat.existingId) categoriesReused++;
    else categoriesToCreate++;
    for (const planned of cat.items) {
      if (planned.action === 'update') itemsToUpdate++;
      else itemsToCreate++;
      changes.push({
        action: planned.action,
        name: planned.item.name,
        category: cat.name,
        price: planned.item.price,
      });
    }
  }

  return {
    categories,
    duplicates,
    invalid,
    itemsToCreate,
    itemsToUpdate,
    categoriesToCreate,
    categoriesReused,
    changes,
  };
}

function validatePlan(plan: ImportPlan, mode: ImportMode) {
  const itemCount = plan.itemsToCreate + plan.itemsToUpdate;
  if (itemCount === 0) {
    if (plan.duplicates.length > 0 && mode === 'add') {
      throw new ApiError(400, 'All of those dishes are already on this menu.');
    }
    throw new ApiError(400, 'No valid dishes found. Check that each dish has a price.');
  }
  if (itemCount > 300) {
    throw new ApiError(400, 'Too many dishes in one import (max 300).');
  }
}

function applyPlan(menuId: string, plan: ImportPlan, mode: ImportMode) {
  if (mode === 'replace') {
    // Order lines keep their own name/price snapshots and item_id is set to
    // NULL via the foreign key, so replacing a menu never erases order history.
    run('DELETE FROM items WHERE menu_id = ?', [menuId]);
    run('DELETE FROM categories WHERE menu_id = ?', [menuId]);
  }

  const maxCat = get<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM categories WHERE menu_id = ?', [menuId]);
  const maxItem = get<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM items WHERE menu_id = ?', [menuId]);
  let catOrder = (maxCat?.m ?? -1) + 1;
  let itemOrder = (maxItem?.m ?? -1) + 1;
  const categoriesOut: { id: string; name: string; description: string | null; sort_order: number; created: boolean }[] = [];
  let categoriesCreated = 0;
  let categoriesReused = 0;
  let itemsCreated = 0;
  let itemsUpdated = 0;

  for (const cat of plan.categories) {
    let categoryId = mode === 'replace' ? null : cat.existingId;
    let createdCategory = false;
    let sortOrder: number;
    if (!categoryId) {
      categoryId = crypto.randomUUID();
      sortOrder = catOrder++;
      run(
        `INSERT INTO categories (id, menu_id, name, description, sort_order) VALUES (?, ?, ?, ?, ?)`,
        [categoryId, menuId, cat.name, null, sortOrder]
      );
      createdCategory = true;
      categoriesCreated++;
    } else {
      const existingCat = get<{ sort_order: number }>(
        'SELECT sort_order FROM categories WHERE id = ? AND menu_id = ?',
        [categoryId, menuId]
      );
      sortOrder = existingCat?.sort_order ?? 0;
      categoriesReused++;
    }
    categoriesOut.push({
      id: categoryId,
      name: cat.name,
      description: null,
      sort_order: sortOrder,
      created: createdCategory,
    });

    for (const planned of cat.items) {
      const item = planned.item;
      if (planned.action === 'update' && planned.existing) {
        const existing = planned.existing;
        run(
          `UPDATE items
           SET name = ?, description = ?, price = ?, photo_url = ?, allergens = ?,
               dietary_tags = ?, is_featured = ?, category_id = ?, updated_at = datetime('now')
           WHERE id = ? AND menu_id = ?`,
          [
            item.name,
            item.descriptionProvided ? item.description : existing.description,
            item.price,
            item.photoProvided ? item.photoUrl : existing.photo_url,
            item.allergensProvided ? JSON.stringify(item.allergens) : existing.allergens,
            item.dietaryProvided ? JSON.stringify(item.dietary) : existing.dietary_tags,
            item.featuredProvided ? item.isFeatured : existing.is_featured,
            categoryId,
            existing.id,
            menuId,
          ]
        );
        itemsUpdated++;
      } else {
        run(
          `INSERT INTO items (id, menu_id, category_id, name, description, price, photo_url, allergens, dietary_tags, is_available, is_featured, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          [
            crypto.randomUUID(),
            menuId,
            categoryId,
            item.name,
            item.description,
            item.price,
            item.photoUrl,
            JSON.stringify(item.allergens),
            JSON.stringify(item.dietary),
            item.isFeatured,
            itemOrder++,
          ]
        );
        itemsCreated++;
      }
    }
  }

  return {
    mode,
    categories_created: categoriesCreated,
    categories_reused: categoriesReused,
    items_created: itemsCreated,
    items_updated: itemsUpdated,
    categories: categoriesOut,
    duplicates_skipped: plan.duplicates.slice(0, 50),
    duplicates_count: plan.duplicates.length,
    invalid_skipped: plan.invalid.length,
    changes: plan.changes.slice(0, 50),
  };
}

// POST /api/menus/[menuId]/items/import — bulk import categories + dishes.
// Modes: add (default), update (upsert by dish name), replace (swap menu
// contents). Existing categories are reused by normalized name. Pass
// dry_run: true to preview counts/changes without writing anything.
// The whole apply step runs in one transaction.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ menuId: string }> }
) {
  await syncDatabase();
  const limited = await enforceRateLimit(request, 'imports', 10, 60_000);
  if (limited) return limited;
  try {
    const { menuId } = await params;
    const body = await request.json().catch(() => ({}));
    const incoming: IncomingCategory[] = Array.isArray(body.categories) ? body.categories : [];
    if (incoming.length === 0) {
      return NextResponse.json({ error: 'Nothing to import' }, { status: 400 });
    }
    if (incoming.length > 40) {
      return NextResponse.json({ error: 'Too many categories in one import (max 40).' }, { status: 400 });
    }
    const modeRaw = typeof body.mode === 'string' ? body.mode : 'add';
    if (!['add', 'update', 'replace'].includes(modeRaw)) {
      return NextResponse.json({ error: 'Unknown import mode.' }, { status: 400 });
    }
    const mode = modeRaw as ImportMode;
    const dryRun = body.dry_run === true;
    const skipDuplicates = body.skip_duplicates !== false;
    const rawItemCount = incoming.reduce(
      (sum, cat) => sum + (Array.isArray(cat.items) ? cat.items.length : 0),
      0
    );
    if (rawItemCount > 1000) {
      return NextResponse.json({ error: 'Too many dishes in one import (max 300).' }, { status: 400 });
    }

    if (dryRun) {
      const menu = get<{ id: string }>('SELECT id FROM menus WHERE id = ?', [menuId]);
      if (!menu) throw new ApiError(404, 'Menu not found');
      if (!canManageRestaurant(request, getRestaurantByMenuId(menuId))) {
        throw new ApiError(403, 'You do not have access to this restaurant. Try opening it from the dashboard.');
      }
      const plan = buildPlan(menuId, incoming, mode, skipDuplicates);
      validatePlan(plan, mode);
      return NextResponse.json({
        preview: true,
        mode,
        categories_created: plan.categoriesToCreate,
        categories_reused: plan.categoriesReused,
        items_created: plan.itemsToCreate,
        items_updated: plan.itemsToUpdate,
        duplicates_count: plan.duplicates.length,
        duplicates_skipped: plan.duplicates.slice(0, 50),
        invalid_skipped: plan.invalid.length,
        changes: plan.changes.slice(0, 50),
      });
    }

    const result = await mutateDatabase(() => {
      const menu = get<{ id: string; restaurant_id: string }>(
        'SELECT id, restaurant_id FROM menus WHERE id = ?',
        [menuId]
      );
      if (!menu) throw new ApiError(404, 'Menu not found');
      if (!canManageRestaurant(request, getRestaurantByMenuId(menuId))) {
        throw new ApiError(403, 'You do not have access to this restaurant. Try opening it from the dashboard.');
      }
      const plan = buildPlan(menuId, incoming, mode, skipDuplicates);
      validatePlan(plan, mode);
      return applyPlan(menuId, plan, mode);
    });

    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, 'Import menu error');
  }
}
