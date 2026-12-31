'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import { showSuccess, showError } from '@/lib/toast';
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
  is_available: boolean;
  is_featured: boolean;
  sort_order: number;
}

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
        const normalized: MenuItem[] = (itemsData.items || []).map((i: any) => ({
          ...i,
          allergens: normalizeAllergens(i.allergens),
          dietary_tags: normalizeAllergens(i.dietary_tags),
          is_available: i.is_available !== 0 && i.is_available !== false,
          is_featured: i.is_featured === 1 || i.is_featured === true,
        }));
        setItems(normalized);
      } catch (err: any) {
        setError(err.message || 'Failed to load menu');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [slug]);

  const menuId = menu?.id;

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
              <span className="serif-italic font-normal text-ink/40">, in progress.</span>
            </h1>
            <p className="mt-2 text-sm text-ink/50">
              {menu?.description || 'Add dishes, set prices, flag allergens — changes go live instantly.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
                  <Layers className="h-4 w-4 text-ink/50" /> Categories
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
                <p className="rounded-2xl bg-ink/[0.04] p-3 text-xs leading-relaxed text-ink/50">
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
                            active ? 'bg-lime text-ink' : 'bg-ink/[0.06] text-ink/50'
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
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/40">
                    Adding to {currentCategory ? `“${currentCategory.name}”` : 'your menu'}
                  </p>
                  <h2 className="mt-1 flex items-center gap-2 text-xl font-bold tracking-[-0.02em]">
                    <Plus className="h-5 w-5 text-ink/40" /> New dish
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
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink/35">$</span>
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
                  Description <span className="normal-case tracking-normal text-ink/35">(optional)</span>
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
                  Allergens <span className="normal-case tracking-normal text-ink/35">(comma-separated)</span>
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
                <p className="text-[11px] text-ink/40">Dishes appear on your live menu the moment you add them.</p>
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
                  <span className="ml-2 font-mono text-[11px] font-normal uppercase tracking-[0.12em] text-ink/35">
                    {activeItems.length} item{activeItems.length === 1 ? '' : 's'}
                  </span>
                </h2>
                {currentCategory?.description && (
                  <span className="hidden text-xs text-ink/45 sm:block">{currentCategory.description}</span>
                )}
              </div>

              {categories.length === 0 ? (
                <div className="card flex flex-col items-center rounded-[1.8rem] px-6 py-12 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-[30%] bg-ink text-lime">
                    <Layers className="h-6 w-6" />
                  </span>
                  <p className="mt-4 font-bold">Start with a category.</p>
                  <p className="mt-1 max-w-xs text-sm text-ink/50">
                    Think appetizers, mains, drinks, dessert. You can rename things anytime.
                  </p>
                </div>
              ) : activeItems.length === 0 ? (
                <div className="card flex flex-col items-center rounded-[1.8rem] px-6 py-12 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-[30%] bg-lime text-ink">
                    <UtensilsCrossed className="h-6 w-6" />
                  </span>
                  <p className="mt-4 font-bold">Nothing in “{currentCategory?.name}” yet.</p>
                  <p className="mt-1 max-w-xs text-sm text-ink/50">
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
                      <span
                        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[1.2rem] text-[1.7rem] shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]"
                        style={{ background: TILE_GRADIENTS[hashString(item.name) % TILE_GRADIENTS.length] }}
                      >
                        <span className="font-serif text-[1.9rem] italic leading-none text-white/95">{dishInitial(item.name)}</span>
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[15px] font-bold leading-tight tracking-[-0.01em]">{item.name}</h3>
                          <span className="rounded-full bg-ink px-2.5 py-0.5 text-[12px] font-bold text-lime">
                            ${Number(item.price).toFixed(2)}
                          </span>
                          {item.is_featured && (
                            <span className="chip chip-glass chip-mono text-ink/60">
                              <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> Featured
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-ink/50">{item.description}</p>
                        )}
                        {item.allergens.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {item.allergens.map(a => (
                              <span key={a} className="rounded-full bg-coral-soft px-2 py-0.5 text-[10px] font-semibold text-[#c53c1f]">
                                {a}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
                        <button
                          onClick={() => toggleAvailability(item)}
                          disabled={updatingId === item.id}
                          aria-pressed={item.is_available}
                          className={`flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-[11.5px] font-semibold transition active:scale-95 disabled:opacity-50 ${
                            item.is_available
                              ? 'bg-lime/80 text-ink ring-1 ring-ink/10'
                              : 'bg-ink/[0.06] text-ink/55'
                          }`}
                          title={item.is_available ? 'Mark as sold out / hidden' : 'Mark as available'}
                        >
                          {item.is_available ? <Check className="h-3 w-3" /> : null}
                          {item.is_available ? 'Available' : 'Hidden'}
                        </button>
                        <button
                          onClick={() => deleteItem(item.id)}
                          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/60 text-ink/45 ring-1 ring-ink/[0.07] transition hover:bg-coral hover:text-white active:scale-95"
                          aria-label={`Delete ${item.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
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
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/40">Live preview</p>
              <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink/40">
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
                    <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink/40">Digital menu</p>
                  </div>
                  <span className="ml-auto flex h-7 w-7 items-center justify-center rounded-full bg-ink text-lime">
                    <Sparkles className="h-3 w-3" />
                  </span>
                </div>
                {/* preview body */}
                <div className="max-h-[380px] overflow-y-auto px-3.5 py-3.5">
                  <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/35">
                    {previewCategory?.name || 'Menu'}
                  </p>
                  <h3 className="mt-1 text-[22px] font-bold leading-[0.98] tracking-[-0.04em]">
                    {previewCategory?.name || 'Your menu'}
                    <span className="serif-italic font-normal">.</span>
                  </h3>
                  <div className="mt-3 space-y-2">
                    {(previewCategory ? items.filter(i => i.category_id === previewCategory.id) : []).map(item => (
                      <div key={item.id} className="flex items-center gap-2 rounded-2xl bg-white/80 p-2 shadow-[0_1px_0_rgba(11,11,12,0.04)]">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{ background: TILE_GRADIENTS[hashString(item.name) % TILE_GRADIENTS.length] }}
                        >
                          <span className="font-serif text-lg italic leading-none text-white/95">{dishInitial(item.name)}</span>
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-bold leading-tight">{item.name}</p>
                          {item.description && <p className="truncate text-[9px] text-ink/45">{item.description}</p>}
                        </div>
                        <span className="text-[11px] font-bold">${Number(item.price).toFixed(2)}</span>
                      </div>
                    ))}
                    {previewCategory && items.filter(i => i.category_id === previewCategory.id).length === 0 && (
                      <p className="rounded-2xl border border-dashed border-ink/10 px-3 py-5 text-center text-[11px] text-ink/40">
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
            <p className="mt-3 px-2 text-center text-[11px] leading-relaxed text-ink/40">
              This is what customers see when they scan your QR code.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
