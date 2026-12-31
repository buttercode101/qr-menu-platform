'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, useParams } from 'next/navigation';
import { showSuccess, showError } from '@/lib/toast';
import {
  Search,
  ShoppingBag,
  Minus,
  Plus,
  X,
  MapPin,
  Star,
  Check,
  ArrowRight,
  UtensilsCrossed,
  Clock,
  Sparkles,
  Bike,
  SearchX,
} from 'lucide-react';

interface Category {
  id: string;
  name: string;
}

interface Item {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category_id: string | null;
  allergens: string;
  dietary_tags?: string;
  is_available: number;
  is_featured: number;
}

interface CartItem extends Item {
  item_id: string;
  quantity: number;
}

const MODE_LABEL: Record<string, string> = {
  table: 'Table ordering',
  unified: 'Digital menu',
  hotel_room: 'Room service',
  hotel: 'Room service',
  self_select: 'Self-select',
  display_only: 'View only',
  tablet_kiosk: 'Kiosk ordering',
};

const TILE_GRADIENTS = [
  'linear-gradient(140deg,#f7d9a0,#e6a552 55%,#a45a1f)',
  'linear-gradient(140deg,#d9f99d,#84cc16 55%,#3f6212)',
  'linear-gradient(140deg,#fecdd3,#fb7185 55%,#9f1239)',
  'linear-gradient(140deg,#bae6fd,#38bdf8 55%,#075985)',
  'linear-gradient(140deg,#ddd6fe,#8b5cf6 55%,#4c1d95)',
  'linear-gradient(140deg,#fde68a,#f59e0b 55%,#92400e)',
  'linear-gradient(140deg,#fbcfe8,#ec4899 55%,#831843)',
  'linear-gradient(140deg,#99f6e4,#14b8a6 55%,#134e4a)',
];

function hashString(str: string) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

function dishInitial(name: string) {
  const cleaned = name.trim().replace(/^[^A-Za-z0-9]+/, '');
  return (cleaned[0] || '·').toUpperCase();
}

const ORDER_TYPES = [
  { id: 'dine_in' as const, label: 'Dine in', Icon: UtensilsCrossed },
  { id: 'pickup' as const, label: 'Pickup', Icon: ShoppingBag },
  { id: 'delivery' as const, label: 'Delivery', Icon: Bike },
];

function parseList(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter(Boolean).map(String);
  } catch {
    // plain comma separated fallback
  }
  return raw.split(',').map(s => s.trim()).filter(Boolean);
}

export default function MenuPage() {
  const searchParams = useSearchParams();
  const routeParams = useParams();
  const slug = searchParams.get('restaurant') || (routeParams.slug as string) || '';
  const mode = searchParams.get('mode') || 'unified';
  const orderingEnabled = mode !== 'display_only';

  const [restaurant, setRestaurant] = useState<any>(null);
  const [menu, setMenu] = useState<any>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [orderType, setOrderType] = useState<'dine_in' | 'pickup' | 'delivery'>('dine_in');
  const [customerName, setCustomerName] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [orderNumber, setOrderNumber] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    async function loadMenu() {
      try {
        const rest = await fetch(`/api/restaurants/${slug}`).then(r => r.json()).catch(() => null);
        if (rest?.restaurant) {
          setRestaurant(rest.restaurant);
        } else {
          setNotFound(true);
          return;
        }
        const menus = await fetch(`/api/restaurants/${slug}/menus`).then(r => r.json()).catch(() => null);
        if (menus?.menus?.length) {
          setMenu(menus.menus[0]);
          const menuId = menus.menus[0].id;
          const cats = await fetch(`/api/restaurants/${slug}/menu/${menuId}/categories`).then(r => r.json()).catch(() => null);
          if (cats?.categories) setCategories(cats.categories);
          const itemsData = await fetch(`/api/restaurants/${slug}/menu/${menuId}/items`).then(r => r.json()).catch(() => null);
          if (itemsData?.items) setItems(itemsData.items);
        }
      } catch (err) {
        console.error('Failed to load menu:', err);
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    }
    if (slug) loadMenu();
    else setLoading(false);
  }, [slug]);

  // Keep the page still behind the cart sheet, and let Escape close it.
  useEffect(() => {
    if (!cartOpen && orderNumber === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (orderNumber !== null) setOrderNumber(null);
      else setCartOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [cartOpen, orderNumber]);

  const categoryName = (id: string | null) => categories.find(c => c.id === id)?.name || '';

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return items.filter(i => {
      const matchesSearch =
        !q ||
        i.name.toLowerCase().includes(q) ||
        (i.description || '').toLowerCase().includes(q);
      return matchesSearch;
    });
  }, [items, searchTerm]);

  const addToCart = (item: Item) => {
    setCart(prev => {
      const existing = prev.find(c => c.item_id === item.id);
      if (existing) {
        return prev.map(c => (c.item_id === item.id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { ...item, item_id: item.id, quantity: 1 }];
    });
    showSuccess(`Added ${item.name}. Good choice.`, 1600);
  };

  const decrement = (itemId: string) => {
    setCart(prev =>
      prev.flatMap(c => {
        if (c.item_id !== itemId) return [c];
        if (c.quantity <= 1) return [];
        return [{ ...c, quantity: c.quantity - 1 }];
      })
    );
  };

  const increment = (itemId: string) => {
    setCart(prev => prev.map(c => (c.item_id === itemId ? { ...c, quantity: c.quantity + 1 } : c)));
  };

  const subtotal = cart.reduce((sum, c) => sum + c.price * c.quantity, 0);
  const cartCount = cart.reduce((sum, c) => sum + c.quantity, 0);
  const isRoomService = mode === 'hotel_room' || mode === 'hotel';

  async function handlePlaceOrder() {
    if (cart.length === 0) return;
    setPlacing(true);
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurant_id: restaurant?.id || slug,
          order_type: orderType,
          table_number: orderType === 'dine_in' && !isRoomService ? tableNumber.trim() || undefined : undefined,
          room_number: isRoomService ? roomNumber.trim() || undefined : undefined,
          customer_name: customerName.trim() || undefined,
          notes: `Order via QR mode: ${mode}`,
          items: cart.map(item => ({
            item_id: item.item_id,
            quantity: item.quantity,
            unit_price: item.price,
          })),
        }),
      });
      if (response.ok) {
        const data = await response.json();
        setOrderNumber(String(data.order_number || ''));
        setCart([]);
        setCartOpen(false);
      } else {
        const data = await response.json().catch(() => ({}));
        showError(data.error || 'Could not place the order. Try again?');
      }
    } catch {
      showError('Network hiccup — please try again.');
    } finally {
      setPlacing(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-paper">
        <div className="mx-auto max-w-3xl px-4 pt-5">
          <div className="skeleton h-[150px] w-full rounded-[2rem]" />
          <div className="skeleton mt-4 h-12 w-full rounded-full" />
          <div className="mt-4 flex gap-2">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="skeleton h-9 w-24 rounded-full" />
            ))}
          </div>
          <div className="mt-6 space-y-3">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="skeleton h-[120px] w-full rounded-[1.6rem]" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !restaurant) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-5">
        <div className="card max-w-md rounded-[2rem] p-10 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-[30%] bg-ink text-lime">
            <UtensilsCrossed className="h-7 w-7" />
          </span>
          <h1 className="mt-5 text-2xl font-bold tracking-tight">This menu isn&apos;t on the table.</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink/55">
            We couldn&apos;t find a menu for “{slug}”. Double-check the QR code or ask your server.
          </p>
        </div>
      </div>
    );
  }

  const renderItemCard = (item: Item, idx: number) => {
    const inCart = cart.find(c => c.item_id === item.id);
    const allergens = parseList(item.allergens);
    const dietary = parseList(item.dietary_tags);
    const gradient = TILE_GRADIENTS[hashString(item.name) % TILE_GRADIENTS.length];
    const soldOut = item.is_available === 0;
    const initial = dishInitial(item.name);

    return (
      <div
        key={item.id}
        className={`card card-hover relative flex gap-3.5 rounded-[1.6rem] p-3.5 sm:p-4 animate-fade-in-up ${soldOut ? 'opacity-60' : ''}`}
        style={{ animationDelay: `${Math.min(idx * 45, 360)}ms` }}
      >
        <div
          className="relative flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-[1.3rem] text-[2rem] shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_10px_22px_-12px_rgba(11,11,12,0.4)] sm:h-[76px] sm:w-[76px]"
          style={{ background: gradient }}
        >
          <span className="font-serif text-[2rem] italic leading-none text-white/95 drop-shadow-sm">{initial}</span>
          {item.is_featured === 1 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-lime shadow-md">
              <Sparkles className="h-3 w-3" />
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-[15px] font-bold leading-tight tracking-[-0.01em]">{item.name}</h3>
            <span className="shrink-0 text-[15px] font-bold tracking-tight tabular-nums">${(item.price || 0).toFixed(2)}</span>
          </div>
          {item.description && (
            <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-ink/55">{item.description}</p>
          )}

          <div className="mt-2 flex flex-wrap items-end justify-between gap-x-2 gap-y-2">
            <div className="flex flex-wrap items-center gap-1">
              {dietary.map(d => (
                <span key={d} className="rounded-full bg-lime/70 px-2 py-0.5 text-[10px] font-semibold text-ink">
                  {d}
                </span>
              ))}
              {allergens.map(a => (
                <span key={a} className="rounded-full bg-coral-soft px-2 py-0.5 text-[10px] font-semibold text-[#c53c1f]">
                  {a}
                </span>
              ))}
              {item.is_featured === 1 && !soldOut && orderingEnabled && (
                <span className="inline-flex items-center gap-1 px-1 font-mono text-[9px] uppercase tracking-[0.1em] text-ink/45">
                  <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> Chef&apos;s pick
                </span>
              )}
            </div>

            {orderingEnabled && (
              <div className="ml-auto shrink-0">
                {soldOut ? (
                  <span className="chip chip-glass chip-mono text-ink/50">Sold out</span>
                ) : inCart ? (
                  <div className="flex items-center gap-1 rounded-full bg-ink p-1 pl-1.5 text-paper">
                    <button
                      onClick={() => decrement(item.id)}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 active:scale-90"
                      aria-label={`Remove one ${item.name}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-5 text-center text-sm font-bold text-lime">{inCart.quantity}</span>
                    <button
                      onClick={() => increment(item.id)}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-lime text-ink transition hover:bg-white active:scale-90"
                      aria-label={`Add one more ${item.name}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => addToCart(item)}
                    className="flex h-10 items-center gap-1.5 rounded-full bg-lime px-4 text-[13px] font-bold text-ink ring-1 ring-ink/80 transition hover:bg-ink hover:text-lime active:scale-95"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const visibleForCategory = (catId: string | null) =>
    filteredItems.filter(i => i.category_id === catId);

  const hasSearch = searchTerm.trim().length > 0;
  const uncategorized = visibleForCategory(null);

  return (
    <div className="min-h-screen bg-paper text-ink">
      {/* Sticky glass header */}
      <header className="sticky top-0 z-30 border-b border-ink/[0.06] bg-paper/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[30%] bg-ink text-sm font-bold text-lime shadow-md">
              {restaurant.name?.slice(0, 1)?.toUpperCase() || 'Q'}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-bold leading-tight tracking-[-0.01em]">{restaurant.name}</h1>
              <p className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45">
                <span className="h-1.5 w-1.5 rounded-full bg-lime animate-pulse-dot" />
                {MODE_LABEL[mode] || 'Digital menu'}
              </p>
            </div>
          </div>

          {orderingEnabled ? (
            <button
              onClick={() => setCartOpen(true)}
              className="relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-ink px-3.5 text-[13px] font-semibold text-paper transition hover:bg-ink-2 active:scale-95"
            >
              <ShoppingBag className="h-4 w-4 text-lime" />
              <span>Cart</span>
              {cartCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-lime px-1 text-[11px] font-bold text-ink animate-pop-in">
                  {cartCount}
                </span>
              )}
            </button>
          ) : (
            <span className="chip chip-glass chip-mono">View only</span>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 pb-32">
        {/* Hero cover */}
        <section className="glass-dark sheen relative mt-4 overflow-hidden rounded-[2rem] px-6 py-7 sm:px-8 sm:py-9">
          <div className="absolute inset-0 bg-dots-light opacity-25" />
          <div
            className="absolute -right-16 -top-16 h-56 w-56 rounded-full opacity-70 blur-2xl"
            style={{ background: 'radial-gradient(circle, #c9f24d55, transparent 70%)' }}
          />
          <div
            className="absolute -bottom-20 -left-10 h-52 w-52 rounded-full opacity-60 blur-2xl"
            style={{ background: 'radial-gradient(circle, #6c5cff55, transparent 70%)' }}
          />
          <div className="relative">
            <span className="chip chip-lime chip-mono">
              <UtensilsCrossed className="h-3 w-3" /> {menu?.title || 'Menu'}
            </span>
            <h2 className="mt-4 max-w-md text-[2rem] font-bold leading-[0.98] tracking-[-0.04em] text-white sm:text-[2.6rem]">
              {restaurant.name}
              <span className="serif-italic font-normal text-lime">.</span>
            </h2>
            {restaurant.description ? (
              <p className="mt-2.5 max-w-md text-[13.5px] leading-relaxed text-white/60">{restaurant.description}</p>
            ) : (
              <p className="mt-2.5 max-w-md text-[13.5px] leading-relaxed text-white/60">
                Freshly made, served with a scan. Browse the menu and order right from your phone.
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] font-medium text-white/70">
              {restaurant.city && (
                <span className="chip border border-white/10 bg-white/10 text-white/80">
                  <MapPin className="h-3 w-3" /> {restaurant.city}
                </span>
              )}
              {restaurant.phone && (
                <span className="chip border border-white/10 bg-white/10 text-white/80">{restaurant.phone}</span>
              )}
              <span className="chip border border-white/10 bg-white/10 text-white/80">
                <Clock className="h-3 w-3" /> {orderingEnabled ? 'Order to your table or to go' : 'Browse at your own pace'}
              </span>
            </div>
          </div>
        </section>

        {/* Search + chips (sticky) */}
        <div className="sticky top-16 z-20 -mx-4 mt-4 bg-paper/85 px-4 pb-3 pt-1 backdrop-blur-xl">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/35" />
            <input
              type="search"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search the menu…"
              aria-label="Search the menu"
              className="input-field !rounded-full !py-3 !pl-11 !pr-4"
            />
          </div>

          {categories.length > 0 && !hasSearch && (
            <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-0.5">
              <button
                onClick={() => setSelectedCategory(null)}
                className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-[13px] font-semibold transition active:scale-95 ${
                  !selectedCategory
                    ? 'bg-ink text-lime shadow-md'
                    : 'border border-ink/10 bg-white/60 text-ink/70 hover:bg-white'
                }`}
              >
                All
              </button>
              {categories.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-[13px] font-semibold transition active:scale-95 ${
                    selectedCategory === cat.id
                      ? 'bg-ink text-lime shadow-md'
                      : 'border border-ink/10 bg-white/60 text-ink/70 hover:bg-white'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Menu content */}
        <main className="mt-4 space-y-8">
          {filteredItems.length === 0 && (
            <div className="card rounded-[2rem] px-6 py-16 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[30%] bg-ink text-lime">
                <SearchX className="h-7 w-7" />
              </div>
              <p className="mt-4 text-lg font-bold tracking-tight">
                {hasSearch ? 'No dishes match that craving.' : 'The menu is being plated.'}
              </p>
              <p className="mt-1 text-sm text-ink/50">
                {hasSearch ? 'Try a different search or browse a category.' : 'Check back in a moment — the kitchen is updating it.'}
              </p>
              {hasSearch && (
                <button onClick={() => setSearchTerm('')} className="btn-dark btn-sm mt-4">
                  Clear search
                </button>
              )}
            </div>
          )}

          {hasSearch && filteredItems.length > 0 && (
            <section>
              <div className="mb-3 flex items-end justify-between">
                <h2 className="text-xl font-bold tracking-[-0.02em]">
                  Results for <span className="serif-italic font-normal">“{searchTerm.trim()}”</span>
                </h2>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink/40">
                  {filteredItems.length} found
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">{filteredItems.map((item, idx) => renderItemCard(item, idx))}</div>
            </section>
          )}

          {!hasSearch &&
            (selectedCategory ? (
              <section>
                <div className="mb-3 flex items-end justify-between">
                  <h2 className="text-2xl font-bold tracking-[-0.03em]">
                    {categoryName(selectedCategory)}
                  </h2>
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink/40">
                    {visibleForCategory(selectedCategory).length} dishes
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {visibleForCategory(selectedCategory).map((item, idx) => renderItemCard(item, idx))}
                </div>
              </section>
            ) : (
              <>
                {categories.map((cat, ci) => {
                  const catItems = visibleForCategory(cat.id);
                  if (catItems.length === 0) return null;
                  return (
                    <section key={cat.id}>
                      <div className="mb-3 flex items-end justify-between">
                        <h2 className="flex items-baseline gap-2 text-2xl font-bold tracking-[-0.03em]">
                          <span className="font-mono text-[11px] font-medium text-ink/30">0{ci + 1}</span>
                          {cat.name}
                        </h2>
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink/40">
                          {catItems.length} dishes
                        </span>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {catItems.map((item, idx) => renderItemCard(item, idx))}
                      </div>
                    </section>
                  );
                })}
                {uncategorized.length > 0 && (
                  <section>
                    <div className="mb-3 flex items-end justify-between">
                      <h2 className="text-2xl font-bold tracking-[-0.03em]">More to explore</h2>
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink/40">
                        {uncategorized.length} dishes
                      </span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {uncategorized.map((item, idx) => renderItemCard(item, idx))}
                    </div>
                  </section>
                )}
              </>
            ))}

          {orderingEnabled && (
            <p className="pb-2 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-ink/30">
              {restaurant.name} · Menu by QRMenu
            </p>
          )}
        </main>
      </div>

      {/* Floating cart bar */}
      {orderingEnabled && cartCount > 0 && !cartOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-paper via-paper/90 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-8">
          <button
            onClick={() => setCartOpen(true)}
            className="glass-dark mx-auto flex w-full max-w-3xl items-center justify-between gap-3 rounded-full py-2.5 pl-2.5 pr-3 text-white transition active:scale-[0.99] animate-fade-in-up hover:shadow-2xl"
          >
            <span className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-lime text-sm font-bold text-ink">
                {cartCount}
              </span>
              <span className="text-left">
                <span className="block text-[14px] font-bold leading-tight">View order</span>
                <span className="block text-[10px] text-white/50">{cartCount} item{cartCount > 1 ? 's' : ''} · ready when you are</span>
              </span>
            </span>
            <span className="flex items-center gap-2 rounded-full bg-lime px-4 py-2.5 text-sm font-bold text-ink">
              ${subtotal.toFixed(2)}
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>
        </div>
      )}

      {/* Cart drawer / bottom sheet */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch">
          <div className="absolute inset-0 bg-ink/50 backdrop-blur-sm animate-in" onClick={() => setCartOpen(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Your order"
            className="animate-sheet-up relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[2rem] bg-paper shadow-2xl sm:h-full sm:max-h-none sm:w-[430px] sm:rounded-none sm:rounded-l-[2rem]"
          >
            <div className="flex items-center justify-between px-5 pb-3 pt-5">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/40">{restaurant.name}</p>
                <h2 className="text-2xl font-bold tracking-[-0.03em]">
                  Your <span className="serif-italic font-normal">order</span>
                </h2>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-ink/10 bg-white/60 transition hover:bg-ink hover:text-paper"
                aria-label="Close cart"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-2">
              {cart.length === 0 ? (
                <div className="py-12 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[30%] bg-ink text-lime">
                    <ShoppingBag className="h-7 w-7" />
                  </div>
                  <p className="mt-4 font-bold">Your cart is feeling a little empty.</p>
                  <p className="mt-1 text-sm text-ink/50">Let&apos;s fix that — the menu is right there.</p>
                  <button onClick={() => setCartOpen(false)} className="btn-primary btn-sm mt-5">
                    Browse the menu
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <p className="label">How are you eating?</p>
                    <div className="grid grid-cols-3 gap-1 rounded-full bg-ink/[0.06] p-1">
                      {ORDER_TYPES.map(({ id: t, label, Icon }) => (
                        <button
                          key={t}
                          onClick={() => setOrderType(t)}
                          className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full px-2 text-[12px] font-semibold transition ${
                            orderType === t ? 'bg-ink text-lime shadow' : 'text-ink/55 hover:text-ink'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {cart.map(c => (
                      <div key={c.item_id} className="card flex items-center gap-3 rounded-[1.4rem] p-3">
                        <span
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                          style={{ background: TILE_GRADIENTS[hashString(c.name) % TILE_GRADIENTS.length] }}
                        >
                          <span className="font-serif text-xl italic leading-none text-white/95">{dishInitial(c.name)}</span>
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13.5px] font-bold leading-tight">{c.name}</p>
                          <p className="text-xs text-ink/45">${c.price.toFixed(2)} each</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1 rounded-full bg-ink p-1 text-paper">
                          <button
                            onClick={() => decrement(c.item_id)}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition active:scale-90"
                            aria-label={`Remove one ${c.name}`}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-4 text-center text-xs font-bold text-lime">{c.quantity}</span>
                          <button
                            onClick={() => increment(c.item_id)}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-lime text-ink transition active:scale-90"
                            aria-label={`Add one ${c.name}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="cust-name" className="label">
                        Name <span className="normal-case tracking-normal text-ink/40">(optional)</span>
                      </label>
                      <input
                        id="cust-name"
                        type="text"
                        autoComplete="given-name"
                        value={customerName}
                        onChange={e => setCustomerName(e.target.value)}
                        placeholder="So we know who to call"
                        className="input-field"
                      />
                    </div>
                    {isRoomService ? (
                      <div>
                        <label htmlFor="cust-room" className="label">
                          Room <span className="normal-case tracking-normal text-ink/40">(optional)</span>
                        </label>
                        <input
                          id="cust-room"
                          type="text"
                          inputMode="numeric"
                          value={roomNumber}
                          onChange={e => setRoomNumber(e.target.value)}
                          placeholder="e.g., 304"
                          className="input-field"
                        />
                      </div>
                    ) : orderType === 'dine_in' ? (
                      <div>
                        <label htmlFor="cust-table" className="label">
                          Table <span className="normal-case tracking-normal text-ink/40">(optional)</span>
                        </label>
                        <input
                          id="cust-table"
                          type="text"
                          inputMode="numeric"
                          value={tableNumber}
                          onChange={e => setTableNumber(e.target.value)}
                          placeholder="e.g., 12"
                          className="input-field"
                        />
                      </div>
                    ) : null}
                  </div>
                </>
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-ink/[0.07] bg-white/50 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur">
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="text-ink/50">Subtotal</span>
                  <span className="text-lg font-bold tracking-tight">${subtotal.toFixed(2)}</span>
                </div>
                <button
                  onClick={handlePlaceOrder}
                  disabled={placing}
                  className="btn-primary w-full py-4 text-[15px] disabled:opacity-60"
                >
                  {placing ? (
                    <>
                      <svg className="h-4 w-4 animate-spin-slow" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                      </svg>
                      Sending to the kitchen…
                    </>
                  ) : (
                    <>
                      Place order · ${subtotal.toFixed(2)} <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
                <p className="mt-2.5 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-ink/35">
                  Pay at the counter · No app needed
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Order confirmation overlay */}
      {orderNumber !== null && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/55 p-4 backdrop-blur-sm sm:items-center">
          <div className="card w-full max-w-md rounded-[2.2rem] p-7 text-center animate-pop-in sm:p-9">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-lime text-ink shadow-[0_16px_36px_-12px_rgba(160,205,30,0.9)] ring-1 ring-ink/80">
              <Check className="h-7 w-7" strokeWidth={3} />
            </span>
            <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink/40">
              {restaurant.name} · Order confirmed
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-[-0.04em]">
              Order <span className="serif-italic font-normal">#{orderNumber}</span> is in!
            </h2>
            <p className="mx-auto mt-3 max-w-xs text-sm leading-relaxed text-ink/55">
              The kitchen has your ticket. Hang tight — deliciousness incoming. We&apos;ll call
              {customerName ? ` ${customerName}` : ' your name'} when it&apos;s ready.
            </p>
            <button onClick={() => setOrderNumber(null)} className="btn-primary mt-6 w-full py-3.5">
              Back to the menu <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
