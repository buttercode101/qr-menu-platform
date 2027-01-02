'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import { showSuccess, showError } from '@/lib/toast';
import { formatMoney, currencySymbol } from '@/lib/format';
import { parseMenuText, SAMPLE_MENU_TEXT } from '@/lib/menu-import';
import { extractTextFromPdf, extractTextFromPlainFile } from '@/lib/pdf-import';
import { DISH_PHOTOS, STARTER_MENUS, type StarterMenu } from '@/lib/templates';
import {
  Plus,
  Trash2,
  ExternalLink,
  UtensilsCrossed,
  Check,
  Sparkles,
  CircleAlert,
  Layers,
  Star,
  Pencil,
  Copy,
  FileText,
  X,
  Upload,
  Image as ImageIcon,
  LayoutTemplate,
  Loader2,
} from 'lucide-react';

interface Category {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
}

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category_id: string | null;
  allergens: string[];
  dietary_tags: string[];
  photo_url?: string | null;
  is_available: boolean;
  is_featured: boolean;
  sort_order: number;
}

// Raw shape returned by the API (is_available / is_featured arrive as 0/1 or boolean)
type MenuItemRaw = {
  id?: string;
  name?: string;
  description?: string | null;
  price?: number;
  category_id?: string | null;
  allergens?: string[];
  dietary_tags?: string[];
  photo_url?: string | null;
  is_available?: number | boolean;
  is_featured?: number | boolean;
  sort_order?: number;
};

interface Menu {
  id: string;
  title: string;
  description: string | null;
  is_published: boolean;
}

const TILE_GRADIENTS = [
  'linear-gradient(140deg,#f7d9a0,#e6a552 55%,#a45a1f)',
  'linear-gradient(140deg,#d9f99d,#84cc16 55%,#3f6212)',
  'linear-gradient(140deg,#fecdd3,#fb7185 55%,#9f1239)',
  'linear-gradient(140deg,#bae6fd,#38bdf8 55%,#075985)',
  'linear-gradient(140deg,#ddd6fe,#8b5cf6 55%,#4c1d95)',
  'linear-gradient(140deg,#fde68a,#f59e0b 55%,#92400e)',
];

const ALLERGEN_SUGGESTIONS = ['gluten', 'dairy', 'nuts', 'shellfish', 'eggs', 'soy'];

function hashString(str: string) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

function dishInitial(name: string) {
  const cleaned = name.trim().replace(/^[^A-Za-z0-9]+/, '');
  return (cleaned[0] || '·').toUpperCase();
}

function normalizeAllergens(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter(Boolean).map(String);
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter(Boolean).map(String);
    } catch {
      return raw.split(',').map(s => s.trim()).filter(Boolean);
    }
  }
  return [];
}

function parseCsv(value: string): string[] {
  return value.split(',').map(s => s.trim()).filter(Boolean);
}

function normalizeMenuItems(raw: MenuItemRaw[]): MenuItem[] {
  return (raw || []).map(i => ({
    id: i.id ?? crypto.randomUUID(),
    name: i.name ?? '',
    description: i.description ?? null,
    price: i.price ?? 0,
    category_id: i.category_id ?? null,
    allergens: normalizeAllergens(i.allergens),
    dietary_tags: normalizeAllergens(i.dietary_tags),
    is_available: i.is_available === true || i.is_available === 1,
    is_featured: i.is_featured === true || i.is_featured === 1,
    sort_order: i.sort_order ?? 0,
  }));
}

export default function MenuEditorPage() {
  const params = useParams();
  const slug = params.slug as string;
  const router = useRouter();

  const [restaurantName, setRestaurantName] = useState('');
  const [menu, setMenu] = useState<Menu | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [currency, setCurrency] = useState('USD');

  // Edit item modal
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    description: '',
    price: '',
    allergens: '',
    dietary: '',
    photo_url: '',
    is_featured: false,
    is_available: true,
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Bulk paste / PDF import
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importExtracting, setImportExtracting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [importFileError, setImportFileError] = useState<string | null>(null);
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [importSkipDuplicates, setImportSkipDuplicates] = useState(true);
  const [importMode, setImportMode] = useState<'add' | 'update' | 'replace'>('add');
  const [importConfirmReplace, setImportConfirmReplace] = useState(false);
  const [importPreviewBusy, setImportPreviewBusy] = useState(false);
  const [importPreview, setImportPreview] = useState<{
    preview: boolean;
    categories_created: number;
    categories_reused: number;
    items_created: number;
    items_updated: number;
    duplicates_count: number;
    invalid_skipped: number;
    changes: { action: 'create' | 'update'; name: string; category: string; price: number }[];
  } | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Built-in starter menus
  const [starterOpen, setStarterOpen] = useState(false);
  const [starterBusyId, setStarterBusyId] = useState<string | null>(null);

  // Dish photo upload state
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // New category form
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');
  const [catFormOpen, setCatFormOpen] = useState(false);

  // New item form
  const [newItemName, setNewItemName] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemAllergens, setNewItemAllergens] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const restRes = await fetch(`/api/restaurants/${slug}`);
        const restData = await restRes.json();
        if (!restData.restaurant) throw new Error('Restaurant not found');
        setRestaurantName(restData.restaurant.name);
        if (restData.restaurant.currency) setCurrency(restData.restaurant.currency);

        const menusRes = await fetch(`/api/restaurants/${slug}/menus`);
        let menusData = await menusRes.json();
        if (!menusData.menus?.length) {
          // Repair older restaurants that were created before the default menu existed
          const createRes = await fetch(`/api/restaurants/${slug}/menus`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: 'Main Menu' }),
          });
          if (!createRes.ok) throw new Error('No menu found');
          menusData = { menus: [{ id: (await createRes.json()).id, title: 'Main Menu', description: null, is_published: 1 }] };
        }

        const menuId = menusData.menus[0].id;
        setMenu(menusData.menus[0]);

        const catRes = await fetch(`/api/restaurants/${slug}/menu/${menuId}/categories`);
        const catData = await catRes.json();
        setCategories(catData.categories || []);
        if (catData.categories?.length) setActiveCategory(catData.categories[0].id);

        const itemsRes = await fetch(`/api/restaurants/${slug}/menu/${menuId}/items`);
        const itemsData = await itemsRes.json();
        setItems(normalizeMenuItems(itemsData.items || []));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load menu');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [slug]);

  const menuId = menu?.id;
  const parsedImport = useMemo(
    () => (importOpen ? parseMenuText(importText) : { categories: [], itemCount: 0 }),
    [importOpen, importText]
  );
  const existingItemKeys = useMemo(
    () => new Set(items.map(i => i.name.trim().replace(/\s+/g, ' ').toLowerCase()).filter(Boolean)),
    [items]
  );
  const parsedDuplicates = useMemo(() => {
    if (!importOpen) return [] as string[];
    const seen = new Set<string>();
    const dups: string[] = [];
    for (const cat of parsedImport.categories) {
      for (const it of cat.items) {
        const key = it.name.trim().replace(/\s+/g, ' ').toLowerCase();
        if (existingItemKeys.has(key) || seen.has(key)) dups.push(it.name);
        seen.add(key);
      }
    }
    return dups;
  }, [importOpen, parsedImport, existingItemKeys]);
  const importableCount =
    importMode === 'add'
      ? Math.max(0, parsedImport.itemCount - (importSkipDuplicates ? parsedDuplicates.length : 0))
      : parsedImport.itemCount;

  // Lock body scroll + close modals with Escape
  useEffect(() => {
    if (!editingItem && !importOpen && !starterOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (editingItem) setEditingItem(null);
      else if (starterOpen) setStarterOpen(false);
      else setImportOpen(false);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [editingItem, importOpen, starterOpen]);

  function openEdit(item: MenuItem) {
    setEditingItem(item);
    setEditForm({
      name: item.name,
      description: item.description || '',
      price: String(item.price),
      allergens: item.allergens.join(', '),
      dietary: item.dietary_tags.join(', '),
      photo_url: item.photo_url || '',
      is_featured: item.is_featured,
      is_available: item.is_available,
    });
  }

  async function saveEdit() {
    if (!menuId || !editingItem) return;
    const price = Number(editForm.price);
    if (!editForm.name.trim()) {
      showError('Give this dish a name.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      showError('That price doesn’t look right.');
      return;
    }
    setSavingEdit(true);
    try {
      const allergens = parseCsv(editForm.allergens);
      const dietary = parseCsv(editForm.dietary);
      const res = await fetch(`/api/menus/${menuId}/items/${editingItem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editForm.name.trim(),
          description: editForm.description.trim(),
          price,
          allergens,
          dietary_tags: dietary,
          photo_url: editForm.photo_url.trim() || null,
          is_featured: editForm.is_featured,
          is_available: editForm.is_available,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showError(data.error || 'Could not save changes. Try again.');
        return;
      }
      const updated: MenuItem = {
        ...editingItem,
        name: editForm.name.trim(),
        description: editForm.description.trim() || null,
        price,
        allergens,
        dietary_tags: dietary,
        photo_url: editForm.photo_url.trim() || null,
        is_featured: editForm.is_featured,
        is_available: editForm.is_available,
      };
      setItems(prev => prev.map(i => (i.id === editingItem.id ? updated : i)));
      setEditingItem(null);
      showSuccess(`"${updated.name}" updated.`);
    } catch {
      showError('Network error — changes not saved.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function toggleFeatured(item: MenuItem) {
    if (!menuId) return;
    const next = !item.is_featured;
    setUpdatingId(item.id);
    setItems(prev => prev.map(i => (i.id === item.id ? { ...i, is_featured: next } : i)));
    try {
      const res = await fetch(`/api/menus/${menuId}/items/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_featured: next }),
      });
      if (!res.ok) throw new Error('save failed');
      showSuccess(next ? `"${item.name}" is now a chef's pick.` : `"${item.name}" removed from chef's picks.`);
    } catch {
      setItems(prev => prev.map(i => (i.id === item.id ? { ...i, is_featured: item.is_featured } : i)));
      showError('Could not update featured status. Try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function duplicateItem(item: MenuItem) {
    if (!menuId || updatingId) return;
    setUpdatingId(item.id);
    try {
      const res = await fetch(`/api/menus/${menuId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `${item.name} (copy)`,
          description: item.description,
          price: item.price,
          category_id: item.category_id,
          allergens: item.allergens,
          dietary_tags: item.dietary_tags,
          photo_url: item.photo_url || undefined,
          is_available: item.is_available,
          is_featured: false,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setItems(prev => [
          ...prev,
          {
            ...item,
            id: data.id,
            name: `${item.name} (copy)`,
            is_featured: false,
            sort_order: prev.length,
          },
        ]);
        showSuccess(`"${item.name}" duplicated.`);
      } else {
        showError('Could not duplicate this dish.');
      }
    } catch {
      showError('Network error — dish not duplicated.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function refreshMenuContent(selectCategoryId?: string) {
    if (!menuId) return;
    const [catRes, itemsRes] = await Promise.all([
      fetch(`/api/restaurants/${slug}/menu/${menuId}/categories`),
      fetch(`/api/restaurants/${slug}/menu/${menuId}/items`),
    ]);
    const catData = await catRes.json().catch(() => ({}));
    const itemsData = await itemsRes.json().catch(() => ({}));
    const cats: Category[] = catData.categories || [];
    setCategories(cats);
    setItems(normalizeMenuItems(itemsData.items || []));
    if (selectCategoryId) setActiveCategory(selectCategoryId);
    else if (cats.length && !cats.some(c => c.id === activeCategory)) setActiveCategory(cats[0].id);
  }

  async function handleImportFile(file: File | null | undefined) {
    if (!file || importExtracting) return;
    setImportFileError(null);
    setImportFileName(file.name);
    const name = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || name.endsWith('.pdf');
    const isText = file.type.startsWith('text/') || /\.(txt|csv|md|markdown)$/.test(name);
    if (!isPdf && !isText) {
      setImportFileError('Upload a PDF, TXT or CSV menu — or paste the text below.');
      setImportFileName(null);
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setImportFileError('That file is larger than 12 MB. Try a smaller PDF or paste the text.');
      setImportFileName(null);
      return;
    }
    setImportExtracting(true);
    setImportProgress(isPdf ? 'Opening PDF…' : 'Reading file…');
    try {
      let text = '';
      if (isPdf) {
        const result = await extractTextFromPdf(file, (page, total) => {
          setImportProgress(`Reading page ${page} of ${total}…`);
        });
        text = result.text;
      } else {
        text = await extractTextFromPlainFile(file);
      }
      if (text.trim().length < 8) {
        setImportFileError(
          'No selectable text found — this looks like a scanned or image-only PDF. Paste the menu text instead, or try a text-based PDF.'
        );
        return;
      }
      setImportText(text);
      setImportPreview(null);
      const parsed = parseMenuText(text);
      if (parsed.itemCount > 0) {
        showSuccess(`Read ${file.name} — ${parsed.itemCount} dish${parsed.itemCount === 1 ? '' : 'es'} found.`);
      } else {
        setImportFileError('We read the file, but couldn’t spot priced dishes. Check the text below and tweak the lines.');
      }
    } catch (err) {
      setImportFileError(err instanceof Error ? err.message : 'Could not read that file. Try pasting the menu text.');
    } finally {
      setImportExtracting(false);
      setImportProgress('');
      if (pdfInputRef.current) pdfInputRef.current.value = '';
    }
  }

  async function handlePhotoUpload(file: File | null | undefined) {
    if (!file || uploadingPhoto) return;
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      showError('Choose a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      showError('Images must be 4 MB or smaller.');
      return;
    }
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`/api/uploads?slug=${encodeURIComponent(slug)}`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showError(data.error || 'Upload failed. Try another image or paste a URL.');
        return;
      }
      if (data.url) {
        setEditForm(f => ({ ...f, photo_url: data.url }));
        showSuccess('Photo uploaded.');
      }
    } catch {
      showError('Network error — photo not uploaded.');
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  }

  async function applyStarter(starter: StarterMenu) {
    if (!menuId || starterBusyId) return;
    setStarterBusyId(starter.id);
    try {
      const res = await fetch(`/api/menus/${menuId}/items/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categories: starter.categories, skip_duplicates: false }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showError(data.error || 'Could not add that starter menu.');
        return;
      }
      await refreshMenuContent(data.categories?.[0]?.id);
      setStarterOpen(false);
      setActiveCategory(data.categories?.[0]?.id || activeCategory);
      showSuccess(
        `${starter.name} added — ${data.items_created} dish${data.items_created === 1 ? '' : 'es'} with photos. Tweak prices and names anytime.`
      );
    } catch {
      showError('Network error — starter menu not added.');
    } finally {
      setStarterBusyId(null);
    }
  }

  async function previewImport() {
    if (!menuId || importPreviewBusy || parsedImport.itemCount === 0) return;
    setImportPreviewBusy(true);
    try {
      const res = await fetch(`/api/menus/${menuId}/items/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categories: parsedImport.categories,
          skip_duplicates: importSkipDuplicates,
          mode: importMode,
          dry_run: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setImportPreview(null);
        showError(data.error || 'Could not preview that import.');
        return;
      }
      setImportPreview(data);
    } catch {
      showError('Network error — could not preview the import.');
    } finally {
      setImportPreviewBusy(false);
    }
  }

  async function runImport() {
    if (!menuId || importBusy || importableCount === 0) return;
    if (importMode === 'replace' && !importConfirmReplace) return;
    setImportBusy(true);
    try {
      const res = await fetch(`/api/menus/${menuId}/items/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categories: parsedImport.categories,
          skip_duplicates: importSkipDuplicates,
          mode: importMode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showError(data.error || 'Could not import that menu.');
        return;
      }
      await refreshMenuContent(data.categories?.[0]?.id);
      setImportOpen(false);
      setImportText('');
      setImportFileError(null);
      setImportFileName(null);
      setImportPreview(null);
      setImportConfirmReplace(false);
      setImportMode('add');
      const skipped = Number(data.duplicates_count) || 0;
      const created = Number(data.items_created) || 0;
      const updated = Number(data.items_updated) || 0;
      showSuccess(
        `${created} dish${created === 1 ? '' : 'es'} added${updated ? ` · ${updated} updated` : ''}${
          data.categories_reused ? ` · ${data.categories_reused} existing categor${data.categories_reused === 1 ? 'y' : 'ies'} reused` : ''
        }${skipped ? ` · ${skipped} duplicate${skipped === 1 ? '' : 's'} skipped` : ''}.`
      );
    } catch {
      showError('Network error — import failed.');
    } finally {
      setImportBusy(false);
    }
  }

  async function createCategory() {
    if (!menuId || !newCategoryName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/menus/${menuId}/categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newCategoryName.trim(), description: newCategoryDesc.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        setCategories([...categories, { id: data.id, name: data.name, description: newCategoryDesc.trim(), sort_order: categories.length }]);
        setActiveCategory(data.id);
        setNewCategoryName('');
        setNewCategoryDesc('');
        setCatFormOpen(false);
        showSuccess(`"${data.name}" category added.`);
      } else {
        showError('Could not add category. Try again.');
      }
    } catch {
      showError('Network error — category not saved.');
    } finally {
      setSaving(false);
    }
  }

  async function createItem() {
    if (!menuId || !activeCategory || !newItemName.trim() || !newItemPrice) return;
    const price = Number(newItemPrice);
    if (!Number.isFinite(price) || price < 0) {
      showError('That price doesn’t look right.');
      return;
    }
    setSaving(true);
    try {
      const allergens = newItemAllergens.split(',').map(s => s.trim()).filter(Boolean);
      const res = await fetch(`/api/menus/${menuId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newItemName.trim(),
          description: newItemDesc.trim(),
          price,
          category_id: activeCategory,
          allergens,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setItems([
          ...items,
          {
            id: data.id,
            name: data.name,
            description: newItemDesc.trim(),
            price: data.price,
            category_id: activeCategory,
            allergens,
            dietary_tags: [],
            is_available: true,
            is_featured: false,
            sort_order: items.length,
          },
        ]);
        setNewItemName('');
        setNewItemDesc('');
        setNewItemPrice('');
        setNewItemAllergens('');
        showSuccess(`"${data.name}" is on the menu. Bon appétit!`);
      } else {
        showError('Could not add item. Try again.');
      }
    } catch {
      showError('Network error — item not saved.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(itemId: string) {
    if (!menuId) return;
    if (!confirm('Delete this item? This removes it from your live menu.')) return;
    setUpdatingId(itemId);
    try {
      const res = await fetch(`/api/menus/${menuId}/items/${itemId}`, { method: 'DELETE' });
      if (res.ok) {
        setItems(prev => prev.filter(i => i.id !== itemId));
        showSuccess('Item removed from the menu.');
      } else {
        showError('Could not delete item. Try again.');
      }
    } catch {
      showError('Network error — item not deleted.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function toggleAvailability(item: MenuItem) {
    if (!menuId) return;
    const next = !item.is_available;
    setUpdatingId(item.id);
    // Optimistic update — rolled back if the save fails
    setItems(prev => prev.map(i => (i.id === item.id ? { ...i, is_available: next } : i)));
    try {
      const res = await fetch(`/api/menus/${menuId}/items/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_available: next }),
      });
      if (!res.ok) throw new Error('save failed');
      showSuccess(next ? `"${item.name}" is back on the menu.` : `"${item.name}" marked as sold out.`);
    } catch {
      setItems(prev => prev.map(i => (i.id === item.id ? { ...i, is_available: item.is_available } : i)));
      showError('Could not update availability. Try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  const addAllergenSuggestion = (a: string) => {
    const current = newItemAllergens.split(',').map(s => s.trim()).filter(Boolean);
    if (current.includes(a)) {
      setNewItemAllergens(current.filter(x => x !== a).join(', '));
    } else {
      setNewItemAllergens([...current, a].join(', '));
    }
  };

  const activeItems = items.filter(i => i.category_id === activeCategory);
  const currentCategory = categories.find(c => c.id === activeCategory);
  const selectedAllergens = newItemAllergens.split(',').map(s => s.trim()).filter(Boolean);
  const previewCategory = currentCategory || categories[0];

  if (loading) {
    return (
      <div className="min-h-screen bg-paper">
        <div className="wrap py-8">
          <div className="skeleton h-16 w-64 rounded-full" />
          <div className="mt-6 grid gap-5 lg:grid-cols-[250px_1fr]">
            <div className="skeleton h-72 rounded-[2rem]" />
            <div className="space-y-4">
              <div className="skeleton h-48 rounded-[2rem]" />
              <div className="skeleton h-28 rounded-[1.6rem]" />
              <div className="skeleton h-28 rounded-[1.6rem]" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-4">
        <div className="card max-w-md rounded-[2rem] p-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-[30%] bg-coral-soft text-coral">
            <CircleAlert className="h-6 w-6" />
          </span>
          <p className="mt-4 text-lg font-bold">{error}</p>
          <button onClick={() => router.push('/dashboard')} className="btn-dark btn-sm mt-5">
            Back to dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-x-clip bg-paper">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="orb orb-lime right-[-14%] top-[-10%] h-[420px] w-[420px] opacity-40" />
        <div className="orb orb-violet bottom-[10%] left-[-14%] h-[420px] w-[420px] opacity-30" />
      </div>

      <AppHeader slug={slug} title="Menu editor" eyebrow={restaurantName || slug} />

      <div className="wrap relative py-6 sm:py-8">
        {/* Page heading */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-lime" /> {categories.length} categories · {items.length} items
            </p>
            <h1 className="mt-2 text-[clamp(2rem,4.5vw,3rem)] font-bold leading-none tracking-[-0.045em]">
              {menu?.title || 'Your menu'}
              <span className="serif-italic font-normal text-ink/60">, in progress.</span>
            </h1>
            <p className="mt-2 text-sm text-ink/60">
              {menu?.description || 'Add dishes, set prices, flag allergens — changes go live instantly.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setStarterOpen(true)}
              className="btn-outline btn-sm"
              aria-haspopup="dialog"
            >
              <LayoutTemplate className="h-3.5 w-3.5" /> Starter menus
            </button>
            <button onClick={() => setImportOpen(true)} className="btn-outline btn-sm" aria-haspopup="dialog">
              <FileText className="h-3.5 w-3.5" /> Import PDF / text
            </button>
            <Link href={`/m/${slug}`} target="_blank" className="btn-outline btn-sm">
              <ExternalLink className="h-3.5 w-3.5" /> View live menu
            </Link>
            <Link href="/dashboard" className="btn-primary btn-sm">
              Done
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[250px_minmax(0,1fr)_310px]">
          {/* LEFT: Categories */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="card rounded-[1.8rem] p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold tracking-tight">
                  <Layers className="h-4 w-4 text-ink/60" /> Categories
                </h2>
                <button
                  onClick={() => setCatFormOpen(v => !v)}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-ink text-lime transition hover:bg-ink-2 active:scale-95"
                  aria-label={catFormOpen ? 'Close new category form' : 'Add category'}
                  aria-expanded={catFormOpen}
                >
                  <Plus className={`h-4 w-4 transition-transform ${catFormOpen ? 'rotate-45' : ''}`} />
                </button>
              </div>

              {categories.length === 0 ? (
                <p className="rounded-2xl bg-ink/[0.04] p-3 text-xs leading-relaxed text-ink/60">
                  No categories yet. Add your first one to start placing dishes.
                </p>
              ) : (
                <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
                  {categories.map(cat => {
                    const count = items.filter(i => i.category_id === cat.id).length;
                    const active = activeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => setActiveCategory(cat.id)}
                        className={`flex min-h-10 shrink-0 items-center justify-between gap-2 rounded-2xl px-3.5 py-2 text-left text-[13px] font-semibold transition active:scale-[0.98] lg:w-full ${
                          active
                            ? 'bg-ink text-lime shadow-[0_8px_20px_-10px_rgba(11,11,12,0.7)]'
                            : 'bg-white/50 text-ink/65 ring-1 ring-ink/[0.06] hover:bg-white hover:text-ink'
                        }`}
                      >
                        <span className="truncate">{cat.name}</span>
                        <span
                          className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                            active ? 'bg-lime text-ink' : 'bg-ink/[0.06] text-ink/60'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* New category form */}
              {(catFormOpen || categories.length === 0) && (
                <div className="mt-4 space-y-2.5 border-t border-ink/[0.07] pt-4 animate-fade-in-up">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={e => setNewCategoryName(e.target.value)}
                    placeholder="Category name"
                    aria-label="New category name"
                    className="input-field !py-2.5"
                    onKeyDown={e => e.key === 'Enter' && createCategory()}
                  />
                  <input
                    type="text"
                    value={newCategoryDesc}
                    onChange={e => setNewCategoryDesc(e.target.value)}
                    placeholder="Short description (optional)"
                    aria-label="New category description"
                    className="input-field !py-2.5"
                    onKeyDown={e => e.key === 'Enter' && createCategory()}
                  />
                  <button
                    onClick={createCategory}
                    disabled={saving || !newCategoryName.trim()}
                    className="btn-primary btn-sm w-full disabled:opacity-40"
                  >
                    Add category
                  </button>
                </div>
              )}
            </div>
          </aside>

          {/* CENTER: Add item + list */}
          <section className="min-w-0 space-y-5">
            {/* Add item */}
            <div className="card relative overflow-hidden rounded-[1.8rem] p-5 sm:p-6">
              <div
                className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full opacity-50 blur-2xl"
                style={{ background: 'radial-gradient(circle, #c9f24d99, transparent 70%)' }}
              />
              <div className="relative mb-4 flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
                    Adding to {currentCategory ? `“${currentCategory.name}”` : 'your menu'}
                  </p>
                  <h2 className="mt-1 flex items-center gap-2 text-xl font-bold tracking-[-0.02em]">
                    <Plus className="h-5 w-5 text-ink/60" /> New dish
                  </h2>
                </div>
                <span className="hidden h-11 w-11 items-center justify-center rounded-[30%] bg-ink text-lime sm:flex">
                  <UtensilsCrossed className="h-5 w-5" />
                </span>
              </div>

              <div className="relative grid grid-cols-1 gap-3.5 sm:grid-cols-[1fr_140px]">
                <div>
                  <label htmlFor="item-name" className="label">Dish name</label>
                  <input
                    id="item-name"
                    type="text"
                    value={newItemName}
                    onChange={e => setNewItemName(e.target.value)}
                    placeholder="e.g., Margherita Pizza"
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="item-price" className="label">Price</label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink/60">{currencySymbol(currency)}</span>
                    <input
                      id="item-price"
                      type="number"
                      step="0.01"
                      min="0"
                      value={newItemPrice}
                      onChange={e => setNewItemPrice(e.target.value)}
                      placeholder="12.99"
                      className="input-field !pl-7"
                    />
                  </div>
                </div>
              </div>

              <div className="relative mt-3.5">
                <label htmlFor="item-desc" className="label">
                  Description <span className="normal-case tracking-normal text-ink/60">(optional)</span>
                </label>
                <input
                  id="item-desc"
                  type="text"
                  value={newItemDesc}
                  onChange={e => setNewItemDesc(e.target.value)}
                  placeholder="San Marzano tomato, fresh basil, fior di latte"
                  className="input-field"
                />
              </div>

              <div className="relative mt-3.5">
                <label htmlFor="item-allergens" className="label">
                  Allergens <span className="normal-case tracking-normal text-ink/60">(comma-separated)</span>
                </label>
                <input
                  id="item-allergens"
                  type="text"
                  value={newItemAllergens}
                  onChange={e => setNewItemAllergens(e.target.value)}
                  placeholder="gluten, dairy, nuts"
                  className="input-field"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ALLERGEN_SUGGESTIONS.map(a => {
                    const on = selectedAllergens.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => addAllergenSuggestion(a)}
                        aria-pressed={on}
                        className={`inline-flex min-h-9 items-center rounded-full px-3.5 text-[12px] font-semibold transition active:scale-95 ${
                          on ? 'bg-ink text-lime' : 'bg-white/60 text-ink/60 ring-1 ring-ink/10 hover:bg-white'
                        }`}
                      >
                        {on ? '✓ ' : '+ '}
                        {a}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="relative mt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[11px] text-ink/60">Dishes appear on your live menu the moment you add them.</p>
                <button
                  onClick={createItem}
                  disabled={saving || !newItemName.trim() || !newItemPrice || !activeCategory}
                  className="btn-primary sm:min-w-[150px] disabled:opacity-40"
                >
                  {saving ? 'Saving…' : (
                    <>
                      <Plus className="h-4 w-4" /> Add to menu
                    </>
                  )}
                </button>
              </div>
              {!activeCategory && (
                <p className="relative mt-2 text-xs font-medium text-coral">Add a category first — then dishes can go in it.</p>
              )}
            </div>

            {/* Items list */}
            <div>
              <div className="mb-3 flex items-end justify-between px-1">
                <h2 className="text-xl font-bold tracking-[-0.02em]">
                  {currentCategory ? currentCategory.name : 'Dishes'}
                  <span className="ml-2 font-mono text-[11px] font-normal uppercase tracking-[0.12em] text-ink/60">
                    {activeItems.length} item{activeItems.length === 1 ? '' : 's'}
                  </span>
                </h2>
                {currentCategory?.description && (
                  <span className="hidden text-xs text-ink/60 sm:block">{currentCategory.description}</span>
                )}
              </div>

              {categories.length === 0 ? (
                <div className="card flex flex-col items-center rounded-[1.8rem] px-6 py-12 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-[30%] bg-ink text-lime">
                    <Layers className="h-6 w-6" />
                  </span>
                  <p className="mt-4 font-bold">Start with a category.</p>
                  <p className="mt-1 max-w-xs text-sm text-ink/60">
                    Think appetizers, mains, drinks, dessert. You can rename things anytime.
                  </p>
                </div>
              ) : activeItems.length === 0 ? (
                <div className="card flex flex-col items-center rounded-[1.8rem] px-6 py-12 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-[30%] bg-lime text-ink">
                    <UtensilsCrossed className="h-6 w-6" />
                  </span>
                  <p className="mt-4 font-bold">Nothing in “{currentCategory?.name}” yet.</p>
                  <p className="mt-1 max-w-xs text-sm text-ink/60">
                    Add your first dish above — it takes about ten seconds.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {activeItems.map((item, idx) => (
                    <li
                      key={item.id}
                      className={`card card-hover flex flex-col gap-3 rounded-[1.6rem] p-4 animate-fade-in-up sm:flex-row sm:items-center sm:gap-4 sm:p-5 ${
                        !item.is_available ? 'opacity-65' : ''
                      }`}
                      style={{ animationDelay: `${Math.min(idx * 40, 240)}ms` }}
                    >
                      {item.photo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- dynamic uploads and dish photos are served through the uploads proxy
                        <img
                          src={item.photo_url}
                          alt=""
                          className="h-14 w-14 shrink-0 rounded-[1.2rem] object-cover"
                        />
                      ) : (
                        <span
                          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[1.2rem] text-[1.7rem] shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]"
                          style={{ background: TILE_GRADIENTS[hashString(item.name) % TILE_GRADIENTS.length] }}
                        >
                          <span className="font-serif text-[1.9rem] italic leading-none text-white/95">{dishInitial(item.name)}</span>
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[15px] font-bold leading-tight tracking-[-0.01em]">{item.name}</h3>
                          <span className="rounded-full bg-ink px-2.5 py-0.5 text-[12px] font-bold text-lime" dir="ltr">
                            {formatMoney(Number(item.price), currency)}
                          </span>
                          {item.is_featured && (
                            <span className="chip chip-glass chip-mono text-ink/60">
                              <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> Featured
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-ink/60">{item.description}</p>
                        )}
                        {item.allergens.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {item.allergens.map(a => (
                              <span key={a} className="rounded-full bg-coral-soft px-2 py-0.5 text-[10px] font-semibold text-[#b13217]">
                                {a}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => openEdit(item)}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/60 text-ink/60 ring-1 ring-ink/[0.07] transition hover:bg-ink hover:text-lime active:scale-95"
                            aria-label={`Edit ${item.name}`}
                            title="Edit dish"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => toggleFeatured(item)}
                            disabled={updatingId === item.id}
                            aria-pressed={item.is_featured}
                            className={`flex h-10 w-10 items-center justify-center rounded-full ring-1 transition active:scale-95 disabled:opacity-50 ${
                              item.is_featured
                                ? 'bg-lime text-ink ring-ink/20'
                                : 'bg-white/60 text-ink/60 ring-ink/[0.07] hover:bg-ink hover:text-lime'
                            }`}
                            aria-label={
                              item.is_featured
                                ? `Remove ${item.name} from chef's picks`
                                : `Feature ${item.name}`
                            }
                            title={item.is_featured ? "Remove from chef's picks" : "Make chef's pick"}
                          >
                            <Star className={`h-4 w-4 ${item.is_featured ? 'fill-amber-400 text-amber-500' : ''}`} />
                          </button>
                          <button
                            onClick={() => duplicateItem(item)}
                            disabled={updatingId === item.id}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/60 text-ink/60 ring-1 ring-ink/[0.07] transition hover:bg-ink hover:text-lime active:scale-95 disabled:opacity-50"
                            aria-label={`Duplicate ${item.name}`}
                            title="Duplicate dish"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => deleteItem(item.id)}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/60 text-ink/60 ring-1 ring-ink/[0.07] transition hover:bg-coral hover:text-white active:scale-95"
                            aria-label={`Delete ${item.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <button
                          onClick={() => toggleAvailability(item)}
                          disabled={updatingId === item.id}
                          aria-pressed={item.is_available}
                          className={`flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-[11.5px] font-semibold transition active:scale-95 disabled:opacity-50 ${
                            item.is_available
                              ? 'bg-lime/80 text-ink ring-1 ring-ink/10'
                              : 'bg-ink/[0.06] text-ink/60'
                          }`}
                          title={item.is_available ? 'Mark as sold out / hidden' : 'Mark as available'}
                        >
                          {item.is_available ? <Check className="h-3 w-3" /> : null}
                          {item.is_available ? 'Available' : 'Hidden'}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* RIGHT: Live phone preview */}
          <aside className="hidden xl:sticky xl:top-24 xl:block xl:self-start">
            <div className="mb-3 flex items-center justify-between px-1">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">Live preview</p>
              <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink/60">
                <span className="h-1.5 w-1.5 rounded-full bg-lime animate-pulse-dot" /> Synced
              </span>
            </div>
            <div className="glass-dark sheen relative rounded-[2.4rem] p-3">
              <div className="mx-auto mb-2 h-1.5 w-16 rounded-full bg-white/15" />
              <div className="overflow-hidden rounded-[1.9rem] bg-paper text-ink">
                {/* preview header */}
                <div className="flex items-center gap-2.5 border-b border-ink/[0.06] px-4 py-3.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[30%] bg-ink text-xs font-bold text-lime">
                    {(restaurantName || 'Q').slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-bold leading-tight">{restaurantName || 'Your restaurant'}</p>
                    <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink/60">Digital menu</p>
                  </div>
                  <span className="ml-auto flex h-7 w-7 items-center justify-center rounded-full bg-ink text-lime">
                    <Sparkles className="h-3 w-3" />
                  </span>
                </div>
                {/* preview body */}
                <div className="max-h-[380px] overflow-y-auto px-3.5 py-3.5">
                  <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/60">
                    {previewCategory?.name || 'Menu'}
                  </p>
                  <h3 className="mt-1 text-[22px] font-bold leading-[0.98] tracking-[-0.04em]">
                    {previewCategory?.name || 'Your menu'}
                    <span className="serif-italic font-normal">.</span>
                  </h3>
                  <div className="mt-3 space-y-2">
                    {(previewCategory ? items.filter(i => i.category_id === previewCategory.id) : []).map(item => (
                      <div key={item.id} className="flex items-center gap-2 rounded-2xl bg-white/80 p-2 shadow-[0_1px_0_rgba(11,11,12,0.04)]">
                        {item.photo_url ? (
                          // eslint-disable-next-line @next/next/no-img-element -- dynamic uploads and dish photos are served through the uploads proxy
                          <img
                            src={item.photo_url}
                            alt=""
                            className="h-9 w-9 shrink-0 rounded-xl object-cover"
                          />
                        ) : (
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                            style={{ background: TILE_GRADIENTS[hashString(item.name) % TILE_GRADIENTS.length] }}
                          >
                            <span className="font-serif text-lg italic leading-none text-white/95">{dishInitial(item.name)}</span>
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-bold leading-tight">{item.name}</p>
                          {item.description && <p className="truncate text-[9px] text-ink/60">{item.description}</p>}
                        </div>
                        <span className="text-[11px] font-bold" dir="ltr">{formatMoney(Number(item.price), currency)}</span>
                      </div>
                    ))}
                    {previewCategory && items.filter(i => i.category_id === previewCategory.id).length === 0 && (
                      <p className="rounded-2xl border border-dashed border-ink/10 px-3 py-5 text-center text-[11px] text-ink/60">
                        Dishes you add will appear here.
                      </p>
                    )}
                  </div>
                </div>
                {/* preview bottom */}
                <div className="border-t border-ink/[0.06] px-3.5 py-3">
                  <div className="flex items-center justify-between rounded-full bg-ink px-3.5 py-2.5 text-[10px] font-semibold text-white">
                    <span>View order</span>
                    <span className="text-lime">$0.00 →</span>
                  </div>
                </div>
              </div>
            </div>
            <p className="mt-3 px-2 text-center text-[11px] leading-relaxed text-ink/60">
              This is what customers see when they scan your QR code.
            </p>
          </aside>
        </div>
      </div>

      {/* Edit dish modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 backdrop-blur-sm sm:items-center sm:p-4">
          <div
            className="absolute inset-0"
            onClick={() => setEditingItem(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Edit ${editingItem.name}`}
            className="card modal-surface animate-sheet-up relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[2.2rem] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[2.2rem] sm:p-7 sm:animate-pop-in"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
                  {currentCategory?.name || 'Menu'}
                </p>
                <h2 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-[-0.03em]">
                  Edit <span className="serif-italic font-normal">dish.</span>
                </h2>
              </div>
              <button
                onClick={() => setEditingItem(null)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/10 bg-white/60 transition hover:bg-ink hover:text-paper"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-[1fr_140px]">
              <div>
                <label htmlFor="edit-name" className="label">Dish name</label>
                <input
                  id="edit-name"
                  type="text"
                  value={editForm.name}
                  onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))}
                  maxLength={120}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="edit-price" className="label">Price</label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink/60">
                    {currencySymbol(currency)}
                  </span>
                  <input
                    id="edit-price"
                    type="number"
                    step="0.01"
                    min="0"
                    value={editForm.price}
                    onChange={e => setEditForm(f => ({ ...f, price: e.target.value }))}
                    className="input-field !pl-9"
                  />
                </div>
              </div>
            </div>

            <div className="mt-3.5">
              <label htmlFor="edit-desc" className="label">
                Description{' '}
                <span className="normal-case tracking-normal text-ink/60">(optional)</span>
              </label>
              <textarea
                id="edit-desc"
                value={editForm.description}
                onChange={e => setEditForm(f => ({ ...f, description: e.target.value }))}
                rows={2}
                maxLength={600}
                className="input-field resize-none"
              />
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-allergens" className="label">
                  Allergens{' '}
                  <span className="normal-case tracking-normal text-ink/60">(comma-separated)</span>
                </label>
                <input
                  id="edit-allergens"
                  type="text"
                  value={editForm.allergens}
                  onChange={e => setEditForm(f => ({ ...f, allergens: e.target.value }))}
                  placeholder="gluten, dairy, nuts"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="edit-dietary" className="label">
                  Dietary tags{' '}
                  <span className="normal-case tracking-normal text-ink/60">(comma-separated)</span>
                </label>
                <input
                  id="edit-dietary"
                  type="text"
                  value={editForm.dietary}
                  onChange={e => setEditForm(f => ({ ...f, dietary: e.target.value }))}
                  placeholder="vegetarian, vegan, gluten-free"
                  className="input-field"
                />
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="label !mb-0">
                  Dish photo <span className="normal-case tracking-normal text-ink/60">(optional)</span>
                </span>
                {editForm.photo_url && (
                  <button
                    type="button"
                    onClick={() => setEditForm(f => ({ ...f, photo_url: '' }))}
                    className="text-[11.5px] font-semibold text-ink/60 underline decoration-ink/20 underline-offset-2 transition hover:text-coral"
                  >
                    Remove photo
                  </button>
                )}
              </div>

              <div className="rounded-[1.4rem] border border-ink/[0.08] bg-white/55 p-3">
                <div className="flex items-center gap-3">
                  {editForm.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- dynamic uploads and dish photos are served through the uploads proxy
                    <img
                      src={editForm.photo_url}
                      alt="Dish preview"
                      className="h-16 w-16 shrink-0 rounded-2xl object-cover shadow-sm"
                    />
                  ) : (
                    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-ink/[0.06] text-ink/60">
                      <ImageIcon className="h-6 w-6" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-bold leading-tight">Upload or pick a photo</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-ink/60">
                      JPG, PNG or WebP up to 4 MB — or use a dish from the library below.
                    </p>
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={uploadingPhoto}
                      className="btn-outline btn-sm mt-2 !min-h-10 disabled:opacity-50"
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {uploadingPhoto ? 'Uploading…' : 'Upload image'}
                    </button>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={e => handlePhotoUpload(e.target.files?.[0])}
                    />
                  </div>
                </div>

                <div className="mt-3 border-t border-ink/[0.06] pt-3">
                  <p className="label !mb-2">Photo library</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {DISH_PHOTOS.map(photo => {
                      const active = editForm.photo_url === photo.url;
                      return (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => setEditForm(f => ({ ...f, photo_url: photo.url }))}
                          aria-label={`Use ${photo.label} photo`}
                          aria-pressed={active}
                          title={photo.label}
                          className={`relative aspect-square overflow-hidden rounded-xl transition active:scale-95 ${
                            active ? 'ring-2 ring-ink ring-offset-1' : 'hover:opacity-85'
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- dynamic uploads and dish photos are served through the uploads proxy */}
                          <img src={photo.url} alt="" className="h-full w-full object-cover" />
                          {active && (
                            <span className="absolute end-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-ink text-lime">
                              <Check className="h-2.5 w-2.5" strokeWidth={3} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3 border-t border-ink/[0.06] pt-3">
                  <label htmlFor="edit-photo" className="label !mb-1.5">
                    Or paste an image URL
                  </label>
                  <input
                    id="edit-photo"
                    type="url"
                    inputMode="url"
                    value={editForm.photo_url}
                    onChange={e => setEditForm(f => ({ ...f, photo_url: e.target.value }))}
                    placeholder="https://…"
                    className="input-field"
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setEditForm(f => ({ ...f, is_featured: !f.is_featured }))}
                aria-pressed={editForm.is_featured}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-2xl px-3 text-[12.5px] font-semibold transition active:scale-[0.98] ${
                  editForm.is_featured
                    ? 'bg-lime text-ink ring-1 ring-ink/30'
                    : 'bg-white/60 text-ink/60 ring-1 ring-ink/10 hover:bg-white'
                }`}
              >
                <Star className={`h-4 w-4 ${editForm.is_featured ? 'fill-amber-400 text-amber-500' : ''}`} />
                Chef&apos;s pick
              </button>
              <button
                type="button"
                onClick={() => setEditForm(f => ({ ...f, is_available: !f.is_available }))}
                aria-pressed={editForm.is_available}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-2xl px-3 text-[12.5px] font-semibold transition active:scale-[0.98] ${
                  editForm.is_available
                    ? 'bg-lime text-ink ring-1 ring-ink/30'
                    : 'bg-white/60 text-ink/60 ring-1 ring-ink/10 hover:bg-white'
                }`}
              >
                <Check className="h-4 w-4" />
                {editForm.is_available ? 'Available' : 'Hidden / sold out'}
              </button>
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
              <button
                onClick={() => setEditingItem(null)}
                className="btn-outline flex-1 justify-center py-3.5"
              >
                Cancel
              </button>
              <button
                onClick={saveEdit}
                disabled={savingEdit}
                className="btn-primary flex-1 justify-center py-3.5 disabled:opacity-60"
              >
                {savingEdit ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Starter menus modal */}
      {starterOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 backdrop-blur-sm sm:items-center sm:p-4">
          <div
            className="absolute inset-0"
            onClick={() => setStarterOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Starter menus"
            className="card modal-surface animate-sheet-up relative max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-[2.2rem] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[2.2rem] sm:p-7 sm:animate-pop-in"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
                  Built-in templates
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-[-0.03em]">
                  Start from a <span className="serif-italic font-normal">great menu.</span>
                </h2>
              </div>
              <button
                onClick={() => setStarterOpen(false)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/10 bg-white/60 transition hover:bg-ink hover:text-paper"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-ink/60">
              Add a chef-tested menu skeleton with categories, descriptions, allergens and dish
              photos. Everything is copied into your menu and stays fully editable.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {STARTER_MENUS.map(starter => {
                const dishCount = starter.categories.reduce((n, c) => n + c.items.length, 0);
                const busy = starterBusyId === starter.id;
                return (
                  <article
                    key={starter.id}
                    className="group flex flex-col overflow-hidden rounded-[1.5rem] border border-ink/[0.08] bg-white/60 shadow-[0_12px_34px_-24px_rgba(11,11,12,0.35)]"
                  >
                    <div className="relative h-28 overflow-hidden bg-ink/10">
                      {/* eslint-disable-next-line @next/next/no-img-element -- dynamic uploads and dish photos are served through the uploads proxy */}
                      <img
                        src={starter.cover}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/10 to-transparent" />
                      <span className="absolute bottom-2.5 start-3 rounded-full bg-white/85 px-2.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-ink/70 backdrop-blur">
                        {starter.cuisine}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[15px] font-bold tracking-[-0.01em]">{starter.name}</h3>
                        <span className="chip chip-glass chip-mono shrink-0 !text-[9.5px]">
                          {dishCount} dishes
                        </span>
                      </div>
                      <p className="mt-1 text-[12px] leading-snug text-ink/60">{starter.description}</p>
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-ink/[0.06] pt-3">
                        <div className="flex -space-x-1.5">
                          {starter.categories
                            .flatMap(c => c.items)
                            .filter(i => i.photo_url)
                            .slice(0, 4)
                            .map((it, i) => (
                              // eslint-disable-next-line @next/next/no-img-element -- dynamic uploads and dish photos are served through the uploads proxy
                              <img
                                key={`${it.name}-${i}`}
                                src={it.photo_url}
                                alt=""
                                className="h-7 w-7 rounded-full object-cover ring-2 ring-white"
                              />
                            ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => applyStarter(starter)}
                          disabled={!!starterBusyId}
                          className="btn-primary btn-sm !min-h-10 disabled:opacity-50"
                        >
                          {busy ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Adding…
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" /> Add to menu
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            <p className="mt-4 text-center text-[11px] text-ink/60">
              Adding a starter menu appends to your existing menu — nothing is overwritten.
            </p>
          </div>
        </div>
      )}

      {/* Bulk import modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 backdrop-blur-sm sm:items-center sm:p-4">
          <div
            className="absolute inset-0"
            onClick={() => setImportOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Import menu from text"
            className="card modal-surface animate-sheet-up relative max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[2.2rem] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[2.2rem] sm:p-7 sm:animate-pop-in"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
                  Bulk import
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-[-0.03em]">
                  Paste it. <span className="serif-italic font-normal">We&apos;ll plate it.</span>
                </h2>
              </div>
              <button
                onClick={() => setImportOpen(false)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/10 bg-white/60 transition hover:bg-ink hover:text-paper"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-[13px] leading-relaxed text-ink/60">
              Upload your printed menu as a PDF — or drop in text copied from a doc, website or
              notes app. We&apos;ll pull out categories, dishes, descriptions and prices, then you
              review before importing.
            </p>

            <div
              className={`mt-4 rounded-[1.4rem] border-2 border-dashed p-4 text-center transition ${
                importExtracting
                  ? 'border-ink/30 bg-white/70'
                  : 'border-ink/15 bg-white/45 hover:border-ink/35 hover:bg-white/70'
              }`}
              onDragOver={e => {
                e.preventDefault();
              }}
              onDrop={e => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) handleImportFile(file);
              }}
            >
              <input
                ref={pdfInputRef}
                id="import-file"
                type="file"
                accept=".pdf,.txt,.csv,.md,application/pdf,text/plain,text/csv"
                className="sr-only"
                onChange={e => handleImportFile(e.target.files?.[0])}
              />
              {importExtracting ? (
                <div className="flex flex-col items-center gap-2 py-1">
                  <Loader2 className="h-6 w-6 animate-spin text-ink/60" />
                  <p className="text-[13px] font-semibold">
                    {importProgress || 'Reading your menu…'}
                  </p>
                  <p className="text-[11.5px] text-ink/60">This happens on your device — nothing is uploaded.</p>
                </div>
              ) : (
                <>
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-ink text-lime">
                    <Upload className="h-5 w-5" />
                  </div>
                  <p className="mt-2.5 text-[13px] font-semibold">
                    {importFileName ? (
                      <>
                        Loaded <span className="text-ink/60">{importFileName}</span>
                      </>
                    ) : (
                      'Upload a PDF, TXT or CSV menu'
                    )}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-ink/60">Drag &amp; drop, or choose a file (max 12 MB)</p>
                  <label
                    htmlFor="import-file"
                    role="button"
                    tabIndex={0}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') pdfInputRef.current?.click();
                    }}
                    className="btn-outline btn-sm mt-3 cursor-pointer !min-h-10"
                  >
                    <FileText className="h-3.5 w-3.5" /> Choose file
                  </label>
                </>
              )}
              {importFileError && (
                <p className="mx-auto mt-3 max-w-sm rounded-xl bg-coral-soft px-3 py-2 text-[11.5px] font-medium leading-snug text-[#8f2d17]">
                  {importFileError}
                </p>
              )}
              <p className="mt-3 text-[10.5px] leading-snug text-ink/60">
                Text-based PDFs work best. Scanned photos of menus can&apos;t be read — paste the text instead.
              </p>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="import-text" className="label !mb-0">
                  Your menu text <span className="normal-case tracking-normal text-ink/60">— editable</span>
                </label>
                <button
                  type="button"
                  onClick={() => setImportText(SAMPLE_MENU_TEXT)}
                  className="text-[11.5px] font-semibold text-ink/60 underline decoration-ink/20 underline-offset-2 transition hover:text-ink"
                >
                  Load sample
                </button>
              </div>
              <textarea
                id="import-text"
                value={importText}
                onChange={e => {
                  setImportText(e.target.value);
                  setImportPreview(null);
                }}
                rows={8}
                spellCheck={false}
                placeholder={'Starters\nCrispy Calamari 11.50\nGolden squid, lemon aioli.\n\nMains\nTruffle Smash Burger 17.50\nDouble patty, aged cheddar.'}
                className="input-field resize-y font-mono text-base leading-relaxed sm:text-[12.5px]"
              />
            </div>

            {importText.trim().length > 0 && (
              <div className="mt-3">
                <p className="label">What should this import do?</p>
                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Import action">
                  {(
                    [
                      { id: 'add', label: 'Add new' },
                      { id: 'update', label: 'Update existing' },
                      { id: 'replace', label: 'Replace menu' },
                    ] as const
                  ).map(option => (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={importMode === option.id}
                      onClick={() => {
                        setImportMode(option.id);
                        setImportPreview(null);
                        setImportConfirmReplace(false);
                      }}
                      className={`min-h-10 rounded-xl border px-2 text-[11.5px] font-semibold transition ${
                        importMode === option.id
                          ? 'border-ink bg-ink text-lime'
                          : 'border-ink/10 bg-white/50 text-ink/70 hover:bg-white'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-ink/60">
                  {importMode === 'add'
                    ? 'Adds dishes as new rows. Existing categories with the same name are reused.'
                    : importMode === 'update'
                      ? 'Matches dishes by name and updates their price/details; new dishes are added.'
                      : 'Removes the current categories and dishes in this menu, then imports this list. Past orders are kept.'}
                </p>
                {importMode === 'replace' && (
                  <label className="mt-2 flex cursor-pointer items-start gap-2 rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2.5 text-[11.5px] font-medium leading-snug text-amber-900">
                    <input
                      type="checkbox"
                      checked={importConfirmReplace}
                      onChange={e => setImportConfirmReplace(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-ink"
                    />
                    <span>I understand this replaces everything currently in this menu.</span>
                  </label>
                )}
              </div>
            )}

            {importText.trim().length > 0 && (
              <div className="mt-3.5 rounded-2xl border border-ink/[0.07] bg-white/60 p-3.5 animate-fade-in-up">
                {parsedImport.itemCount > 0 ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="chip chip-lime chip-mono !text-[10px]">
                        {parsedImport.categories.length} categor
                        {parsedImport.categories.length === 1 ? 'y' : 'ies'}
                      </span>
                      <span className="chip chip-ink chip-mono !text-[10px]">
                        {parsedImport.itemCount} dish{parsedImport.itemCount === 1 ? '' : 'es'}
                      </span>
                      <span className="ms-auto text-[11px] text-ink/60">Preview</span>
                    </div>
                    <div className="no-scrollbar mt-2.5 max-h-36 space-y-2 overflow-y-auto pe-1">
                      {parsedImport.categories.map(cat => (
                        <div key={cat.name}>
                          <p className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-ink/60">
                            {cat.name}
                          </p>
                          <p className="mt-0.5 text-[12px] leading-relaxed text-ink/60">
                            {cat.items
                              .slice(0, 4)
                              .map(it => `${it.name} · ${formatMoney(it.price, currency)}`)
                              .join('  ·  ')}
                            {cat.items.length > 4 ? `  ·  +${cat.items.length - 4} more` : ''}
                          </p>
                        </div>
                      ))}
                    </div>

                    {parsedDuplicates.length > 0 && (
                      <div className="mt-3 rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-[11.5px] font-medium leading-snug text-amber-900">
                            {parsedDuplicates.length}{' '}
                            {importMode === 'add'
                              ? `duplicate dish${parsedDuplicates.length === 1 ? '' : 'es'} found`
                              : `dish${parsedDuplicates.length === 1 ? '' : 'es'} already on this menu`}
                            : {parsedDuplicates.slice(0, 3).join(', ')}
                            {parsedDuplicates.length > 3 ? ` +${parsedDuplicates.length - 3} more` : ''}
                            {importMode === 'update' ? ' — these will be updated in place.' : ''}
                          </p>
                          {importMode === 'add' && (
                            <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-ink">
                              <input
                                type="checkbox"
                                checked={importSkipDuplicates}
                                onChange={e => {
                                  setImportSkipDuplicates(e.target.checked);
                                  setImportPreview(null);
                                }}
                                className="h-3.5 w-3.5 accent-ink"
                              />
                              Skip
                            </label>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={previewImport}
                        disabled={importPreviewBusy || importableCount === 0}
                        className="btn-outline btn-sm disabled:opacity-40"
                      >
                        {importPreviewBusy ? 'Checking…' : 'Preview changes'}
                      </button>
                      {importPreview && (
                        <p className="text-[11px] font-medium leading-snug text-ink/70">
                          {importPreview.items_created} new · {importPreview.items_updated} updated ·{' '}
                          {importPreview.categories_reused} existing categor
                          {importPreview.categories_reused === 1 ? 'y' : 'ies'} reused
                          {importPreview.invalid_skipped
                            ? ` · ${importPreview.invalid_skipped} invalid skipped`
                            : ''}
                        </p>
                      )}
                    </div>
                    {importPreview && importPreview.changes.length > 0 && (
                      <div className="no-scrollbar mt-2 max-h-28 space-y-1 overflow-y-auto rounded-xl border border-ink/[0.07] bg-white/60 p-2.5">
                        {importPreview.changes.slice(0, 20).map((change, i) => (
                          <p key={`${change.action}-${change.name}-${i}`} className="text-[11.5px] leading-snug text-ink/70">
                            <span
                              className={`me-1.5 rounded-md px-1.5 py-0.5 font-mono text-[9px] uppercase ${
                                change.action === 'update'
                                  ? 'bg-sky-100 text-sky-900'
                                  : 'bg-lime/40 text-ink'
                              }`}
                            >
                              {change.action === 'update' ? 'Update' : 'Add'}
                            </span>
                            {change.name} · {formatMoney(change.price, currency)}
                          </p>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-[12.5px] leading-relaxed text-ink/60">
                    No priced dishes found yet. Make sure each dish line ends with a price, like
                    “Margherita Pizza 12.50”.
                  </p>
                )}
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
              <button
                onClick={() => setImportOpen(false)}
                className="btn-outline flex-1 justify-center py-3.5"
              >
                Cancel
              </button>
              <button
                onClick={runImport}
                disabled={
                  importBusy ||
                  importableCount === 0 ||
                  (importMode === 'replace' && !importConfirmReplace)
                }
                className="btn-primary flex-1 justify-center py-3.5 disabled:opacity-40"
              >
                {importBusy
                  ? importMode === 'replace'
                    ? 'Replacing…'
                    : 'Importing…'
                  : importMode === 'replace'
                    ? `Replace menu with ${importableCount || ''} dish${importableCount === 1 ? '' : 'es'}`
                    : importMode === 'update'
                      ? `Import & update ${importableCount || ''} dish${importableCount === 1 ? '' : 'es'}`
                      : `Import ${importableCount || ''} dish${importableCount === 1 ? '' : 'es'}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
