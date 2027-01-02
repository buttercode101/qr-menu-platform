'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useParams } from 'next/navigation';
import { showSuccess, showError } from '@/lib/toast';
import { formatMoney, parseList } from '@/lib/format';
import {
  languageMeta,
  normalizeLanguages,
  itemText,
  translator,
  isLangCode,
  type LangCode,
} from '@/lib/i18n';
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
  Globe,
  SlidersHorizontal,
  CircleAlert,
  RotateCcw,
  ExternalLink,
  BellRing,
  Receipt,
  Trash2,
} from 'lucide-react';

interface Category {
  id: string;
  name: string;
  description?: string | null;
  sort_order?: number;
}

interface Item {
  id: string;
  menu_id: string;
  name: string;
  description: string | null;
  price: number;
  category_id: string | null;
  allergens: string;
  dietary_tags?: string;
  translations?: string | null;
  photo_url?: string | null;
  is_available: number;
  is_featured: number;
}

interface Menu {
  id: string;
  title: string;
  description: string | null;
  categories: Category[];
  items: Item[];
}

interface Restaurant {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  city: string | null;
  state?: string | null;
  zip?: string | null;
  phone: string | null;
  website?: string | null;
  logo_url?: string | null;
  hero_image_url?: string | null;
  currency?: string | null;
  languages?: string | null;
  primary_language?: string | null;
  google_review_url?: string | null;
  accepting_orders?: number | null;
  template?: string | null;
}

interface CartLine {
  item_id: string;
  quantity: number;
  note: string;
}

interface DetailedCartLine extends CartLine {
  item: Item;
}

interface SavedOrder {
  id: string;
  order_number: number | string;
  status?: string;
  ts?: number;
}

interface TrackedOrder {
  id: string;
  order_number: number;
  status: string;
  order_type: string;
  table_number: string | null;
  room_number: string | null;
  customer_name: string | null;
  notes: string | null;
  total_amount: number;
  created_at: string;
  restaurant: { name: string; slug: string; currency: string };
  items: {
    item_id: string;
    name: string;
    quantity: number;
    unit_price: number;
    notes: string | null;
    line_total: number;
  }[];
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

const ORDER_TYPES = [
  { id: 'dine_in' as const, key: 'dineIn' as const, Icon: UtensilsCrossed },
  { id: 'pickup' as const, key: 'pickup' as const, Icon: ShoppingBag },
  { id: 'delivery' as const, key: 'delivery' as const, Icon: Bike },
];

const TRACK_STEPS = [
  { id: 'PENDING', key: 'pending' as const },
  { id: 'PREPARING', key: 'preparing' as const },
  { id: 'COMPLETED', key: 'completed' as const },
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

function readCart(slug: string): CartLine[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = localStorage.getItem(`qr_cart_${slug}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (c: unknown): c is { item_id: string; quantity: number; note?: unknown } =>
          !!c &&
          typeof c === 'object' &&
          typeof (c as { item_id?: unknown }).item_id === 'string' &&
          Number((c as { quantity?: unknown }).quantity) > 0
      )
      .map(c => ({
        item_id: c.item_id,
        quantity: Math.max(1, Math.min(99, Math.floor(Number(c.quantity) || 1))),
        note: typeof c.note === 'string' ? c.note.slice(0, 200) : '',
      }));
  } catch {
    return [];
  }
}

export default function MenuPage() {
  const searchParams = useSearchParams();
  const routeParams = useParams();
  const slug = searchParams.get('restaurant') || (routeParams.slug as string) || '';
  const mode = searchParams.get('mode') || 'unified';
  const qrParam = searchParams.get('qr') || searchParams.get('qr_id') || '';
  const prefillTable = searchParams.get('table') || '';
  const prefillRoom = searchParams.get('room') || '';
  const orderingEnabled = mode !== 'display_only';

  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [menus, setMenus] = useState<Menu[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [lang, setLang] = useState<LangCode>('en');
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);
  // Stable token per checkout attempt so network retries cannot create duplicate orders.
  const orderTokenRef = useRef<string | null>(null);

  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [chefOnly, setChefOnly] = useState(false);
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [avoidAllergens, setAvoidAllergens] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [orderType, setOrderType] = useState<'dine_in' | 'pickup' | 'delivery'>('dine_in');
  const [customerName, setCustomerName] = useState('');
  const [tableNumber, setTableNumber] = useState(prefillTable);
  const [roomNumber, setRoomNumber] = useState(prefillRoom);
  const [orderNote, setOrderNote] = useState('');
  const [placing, setPlacing] = useState(false);

  const [savedOrder, setSavedOrder] = useState<SavedOrder | null>(null);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [trackingId, setTrackingId] = useState<string | null>(null);
  const [trackingNumber, setTrackingNumber] = useState<number | string | null>(null);
  const [tracked, setTracked] = useState<TrackedOrder | null>(null);

  const [rating, setRating] = useState(0);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingSent, setRatingSent] = useState(false);
  const [rated, setRated] = useState(false);

  // Dish detail sheet
  const [detailItem, setDetailItem] = useState<Item | null>(null);
  const [detailQty, setDetailQty] = useState(1);
  const [detailNote, setDetailNote] = useState('');

  // Table-side service (call waiter / request bill)
  const [serviceType, setServiceType] = useState<'waiter' | 'bill' | null>(null);
  const [serviceTable, setServiceTable] = useState(prefillTable);
  const [serviceBusy, setServiceBusy] = useState(false);
  const [serviceSent, setServiceSent] = useState<'waiter' | 'bill' | null>(null);

  const t = useMemo(() => translator(lang), [lang]);
  const rtl = languageMeta(lang).dir === 'rtl';

  // ── Load everything the menu needs in one request ────────────────────────────
  useEffect(() => {
    let cancelled = false;
    async function loadMenu() {
      try {
        const res = await fetch(
          `/api/public/menu/${encodeURIComponent(slug)}?mode=${encodeURIComponent(mode)}`
        );
        if (!res.ok) {
          if (!cancelled) setNotFound(true);
          return;
        }
        const json = await res.json();
        if (cancelled) return;

        const r: Restaurant = json.restaurant;
        const ms: Menu[] = Array.isArray(json.menus) ? json.menus : [];
        setRestaurant(r);
        setMenus(ms);
        setActiveMenuId(ms[0]?.id || null);

        // Language: saved preference (if offered here) > restaurant primary > English
        const supported = normalizeLanguages(r.languages);
        let nextLang: LangCode =
          r.primary_language && isLangCode(r.primary_language)
            ? r.primary_language
            : supported[0] || 'en';
        try {
          const savedLang = localStorage.getItem('qr_menu_lang');
          if (savedLang && isLangCode(savedLang) && supported.includes(savedLang)) {
            nextLang = savedLang;
          }
        } catch {
          // storage blocked — use restaurant default
        }
        setLang(nextLang);

        // Remember the guest's table/room across visits so ordering & service are one tap.
        try {
          const savedTable = localStorage.getItem(`qr_table_${slug}`);
          if (savedTable && !prefillTable) {
            setTableNumber(savedTable);
            setServiceTable(savedTable);
          }
          const savedRoom = localStorage.getItem(`qr_room_${slug}`);
          if (savedRoom && !prefillRoom) setRoomNumber(savedRoom);
        } catch {
          // storage blocked — no problem
        }

        // Restore the guest's cart, dropping dishes that are gone or sold out
        const allItems = new Map<string, Item>();
        ms.forEach(m => m.items.forEach(it => allItems.set(it.id, it)));
        const restored = readCart(slug)
          .filter(c => {
            const it = allItems.get(c.item_id);
            return !!it && it.is_available !== 0;
          })
          .map(c => ({ ...c }));
        setCart(restored);

        // Restore the guest's most recent order (last 12 hours) for live tracking
        try {
          const raw = localStorage.getItem(`qr_order_${slug}`);
          if (raw) {
            const parsed = JSON.parse(raw) as SavedOrder;
            if (
              parsed &&
              typeof parsed.id === 'string' &&
              parsed.order_number !== undefined &&
              Date.now() - Number(parsed.ts || 0) < 12 * 60 * 60 * 1000
            ) {
              setSavedOrder(parsed);
            }
          }
        } catch {
          // ignore malformed saved order
        }
      } catch (err) {
        console.error('Failed to load menu:', err);
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setTimeout(() => setLoading(false), 0);
      }
    }
    if (slug) loadMenu();
    else setTimeout(() => setLoading(false), 0);
    return () => {
      cancelled = true;
    };
  }, [slug, mode, prefillTable, prefillRoom]);

  // Record a QR scan once per browser session (attributed to the QR id or mode)
  useEffect(() => {
    if (!restaurant || !orderingEnabled) return;
    const key = `qr_scan_${slug}_${qrParam || mode}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      // sessionStorage unavailable — still record the scan
    }
    fetch(`/api/qr-codes/${encodeURIComponent(slug)}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qr_id: qrParam || undefined, mode }),
    }).catch(() => {});
  }, [restaurant, slug, mode, qrParam, orderingEnabled]);

  // Persist cart per restaurant
  useEffect(() => {
    if (loading || !slug) return;
    try {
      localStorage.setItem(`qr_cart_${slug}`, JSON.stringify(cart));
    } catch {
      // storage full or blocked — cart just won't survive a refresh
    }
  }, [cart, slug, loading]);

  // Persist language choice
  useEffect(() => {
    if (loading) return;
    try {
      localStorage.setItem('qr_menu_lang', lang);
    } catch {
      // ignore
    }
  }, [lang, loading]);

  // Persist the guest's table / room number for the next scan
  useEffect(() => {
    if (loading || !slug) return;
    try {
      if (tableNumber.trim()) localStorage.setItem(`qr_table_${slug}`, tableNumber.trim().slice(0, 20));
      if (roomNumber.trim()) localStorage.setItem(`qr_room_${slug}`, roomNumber.trim().slice(0, 20));
    } catch {
      // ignore
    }
  }, [tableNumber, roomNumber, slug, loading]);

  // Close the language popover on outside click
  useEffect(() => {
    if (!langOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) setLangOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [langOpen]);

  // Keep the page still behind the sheet and let Escape close the topmost layer
  useEffect(() => {
    const anyOpen = cartOpen || trackingOpen || langOpen || !!detailItem || !!serviceType;
    if (!anyOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (langOpen) {
        setLangOpen(false);
      } else if (serviceType) {
        setServiceType(null);
        setServiceSent(null);
      } else if (detailItem) {
        setDetailItem(null);
      } else if (trackingOpen) {
        setTrackingOpen(false);
      } else if (cartOpen) {
        setCartOpen(false);
      }
    };
    const prevOverflow = document.body.style.overflow;
    if (anyOpen) document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [cartOpen, trackingOpen, langOpen, detailItem, serviceType]);

  // Live-track the open order (poll every 5s until it's ready or cancelled)
  useEffect(() => {
    if (!trackingOpen || !trackingId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const load = async () => {
      try {
        const res = await fetch(`/api/public/orders/${encodeURIComponent(trackingId)}`);
        if (!res.ok) {
          if (!cancelled) timer = setTimeout(load, 8000);
          return;
        }
        const json = await res.json();
        if (cancelled) return;
        const order: TrackedOrder = json.order;
        setTracked(order);
        if (order.status !== 'COMPLETED' && order.status !== 'CANCELLED') {
          timer = setTimeout(load, 5000);
        }
      } catch {
        if (!cancelled) timer = setTimeout(load, 8000);
      }
    };
    load();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [trackingOpen, trackingId]);

  // Refresh the rated flag + reset the form whenever the tracked order changes
  useEffect(() => {
    const t = setTimeout(() => {
      setRating(0);
      setRatingComment('');
      setRatingBusy(false);
      setRatingSent(false);
      if (!trackingId) {
        setRated(false);
        return;
      }
      try {
        setRated(localStorage.getItem(`qr_rated_${trackingId}`) === '1');
      } catch {
        setRated(false);
      }
    }, 0);
    return () => clearTimeout(t);
  }, [trackingId]);

  // ── Derived data ─────────────────────────────────────────────────────────────
  const currency = restaurant?.currency || 'USD';
  const money = (value: number) => formatMoney(value, currency);
  const acceptingOrders = restaurant?.accepting_orders !== 0;
  const hasOrdering = orderingEnabled && acceptingOrders;
  const supportedLangs = useMemo(() => normalizeLanguages(restaurant?.languages), [restaurant]);

  const activeMenu = useMemo(
    () => menus.find(m => m.id === activeMenuId) || menus[0] || null,
    [menus, activeMenuId]
  );
  const categories = useMemo(() => activeMenu?.categories || [], [activeMenu]);
  const items = useMemo(() => activeMenu?.items || [], [activeMenu]);

  const itemIndex = useMemo(() => {
    const map = new Map<string, Item>();
    menus.forEach(m => m.items.forEach(it => map.set(it.id, it)));
    return map;
  }, [menus]);

  const detailedCart = useMemo(
    () =>
      cart
        .map(c => {
          const item = itemIndex.get(c.item_id);
          return item ? { ...c, item } : null;
        })
        .filter(Boolean) as DetailedCartLine[],
    [cart, itemIndex]
  );
  const subtotal = detailedCart.reduce((sum, c) => sum + c.item.price * c.quantity, 0);
  const cartCount = detailedCart.reduce((sum, c) => sum + c.quantity, 0);
  const isRoomService = mode === 'hotel_room' || mode === 'hotel';

  // Lightweight upsell: available dishes the guest hasn't added yet, featured first.
  const suggestions = useMemo(() => {
    if (detailedCart.length === 0) return [] as Item[];
    const inCart = new Set(cart.map(c => c.item_id));
    const pool = items.filter(i => i.is_available !== 0 && !inCart.has(i.id));
    const featured = pool.filter(i => i.is_featured === 1);
    const rest = pool.filter(i => i.is_featured !== 1);
    return [...featured, ...rest].slice(0, 4);
  }, [items, cart, detailedCart.length]);

  const dietaryOptions = useMemo(() => {
    const set = new Set<string>();
    items.forEach(i => parseList(i.dietary_tags).forEach(tag => set.add(tag)));
    return Array.from(set).slice(0, 12);
  }, [items]);

  const allergenOptions = useMemo(() => {
    const set = new Set<string>();
    items.forEach(i => parseList(i.allergens).forEach(a => set.add(a)));
    return Array.from(set).slice(0, 14);
  }, [items]);

  const hasSearch = searchTerm.trim().length > 0;

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return items.filter(i => {
      if (chefOnly && i.is_featured !== 1) return false;
      if (activeTags.length) {
        const tags = parseList(i.dietary_tags).map(s => s.toLowerCase());
        if (!activeTags.every(tag => tags.includes(tag))) return false;
      }
      if (avoidAllergens.length) {
        const all = parseList(i.allergens).map(s => s.toLowerCase());
        if (avoidAllergens.some(a => all.includes(a.toLowerCase()))) return false;
      }
      if (!q) return true;
      const loc = itemText(i, lang);
      const hay = `${loc.name} ${loc.description || ''} ${i.name} ${i.description || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, searchTerm, chefOnly, activeTags, avoidAllergens, lang]);

  const visibleItems = useMemo(
    () =>
      !hasSearch && selectedCategory
        ? filteredItems.filter(i => i.category_id === selectedCategory)
        : filteredItems,
    [filteredItems, hasSearch, selectedCategory]
  );

  const isFiltering =
    hasSearch || !!selectedCategory || chefOnly || activeTags.length > 0 || avoidAllergens.length > 0;
  const filterCount = activeTags.length + avoidAllergens.length + (chefOnly ? 1 : 0);

  const categoryName = (id: string | null) => categories.find(c => c.id === id)?.name || '';
  const visibleForCategory = (catId: string | null) =>
    filteredItems.filter(i => i.category_id === catId);
  const uncategorized = visibleForCategory(null);

  // ── Actions ──────────────────────────────────────────────────────────────────
  function switchMenu(id: string) {
    if (id === activeMenuId) return;
    setActiveMenuId(id);
    setSelectedCategory(null);
    setSearchTerm('');
    setChefOnly(false);
    setActiveTags([]);
    setAvoidAllergens([]);
    setFilterOpen(false);
  }

  function clearAllFilters() {
    setSearchTerm('');
    setSelectedCategory(null);
    setChefOnly(false);
    setActiveTags([]);
    setAvoidAllergens([]);
    setFilterOpen(false);
  }

  function toggleTag(tag: string) {
    setActiveTags(prev => (prev.includes(tag) ? prev.filter(x => x !== tag) : [...prev, tag]));
  }

  function toggleAvoid(allergen: string) {
    setAvoidAllergens(prev =>
      prev.includes(allergen) ? prev.filter(x => x !== allergen) : [...prev, allergen]
    );
  }

  function addToCart(item: Item) {
    setCart(prev => {
      const existing = prev.find(c => c.item_id === item.id);
      if (existing) {
        return prev.map(c =>
          c.item_id === item.id ? { ...c, quantity: Math.min(99, c.quantity + 1) } : c
        );
      }
      return [...prev, { item_id: item.id, quantity: 1, note: '' }];
    });
    const loc = itemText(item, lang);
    showSuccess(`${t('add')} · ${loc.name}`, 1500);
  }

  function decrement(itemId: string) {
    setCart(prev =>
      prev.flatMap(c => {
        if (c.item_id !== itemId) return [c];
        if (c.quantity <= 1) return [];
        return [{ ...c, quantity: c.quantity - 1 }];
      })
    );
  }

  function increment(itemId: string) {
    setCart(prev =>
      prev.map(c =>
        c.item_id === itemId ? { ...c, quantity: Math.min(99, c.quantity + 1) } : c
      )
    );
  }

  function setLineNote(itemId: string, note: string) {
    setCart(prev =>
      prev.map(c => (c.item_id === itemId ? { ...c, note: note.slice(0, 200) } : c))
    );
  }

  function openDetail(item: Item) {
    const existing = cart.find(c => c.item_id === item.id);
    setDetailItem(item);
    setDetailQty(existing?.quantity || 1);
    setDetailNote(existing?.note || '');
  }

  function closeDetail() {
    setDetailItem(null);
  }

  function commitDetail() {
    if (!detailItem || !restaurant) return;
    const item = detailItem;
    const qty = Math.max(1, Math.min(99, detailQty));
    const note = detailNote.trim().slice(0, 200);
    setCart(prev => {
      const existing = prev.find(c => c.item_id === item.id);
      if (existing) {
        return prev.map(c => (c.item_id === item.id ? { ...c, quantity: qty, note } : c));
      }
      return [...prev, { item_id: item.id, quantity: qty, note }];
    });
    const loc = itemText(item, lang);
    showSuccess(`${t('add')} · ${loc.name}${qty > 1 ? ` ×${qty}` : ''}`, 1600);
    setDetailItem(null);
  }

  function removeDetailFromCart() {
    if (!detailItem) return;
    const id = detailItem.id;
    setCart(prev => prev.filter(c => c.item_id !== id));
    setDetailItem(null);
  }

  function openService(type: 'waiter' | 'bill') {
    setServiceSent(null);
    setServiceType(type);
    if (!serviceTable && tableNumber) setServiceTable(tableNumber);
  }

  function closeService() {
    setServiceType(null);
    setServiceSent(null);
  }

  async function submitService() {
    if (!serviceType || serviceBusy || !restaurant) return;
    setServiceBusy(true);
    try {
      const res = await fetch(`/api/public/service/${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: serviceType,
          table_number: serviceTable.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error('failed');
      setServiceSent(serviceType);
      if (serviceTable.trim()) setTableNumber(serviceTable.trim().slice(0, 20));
      showSuccess(
        serviceType === 'waiter' ? t('serviceSentWaiter') : t('serviceSentBill'),
        3000
      );
    } catch {
      showError(t('serviceError'));
    } finally {
      setServiceBusy(false);
    }
  }

  function openTracking(order: { id: string; order_number: number | string }) {
    setTracked(null);
    setTrackingId(order.id);
    setTrackingNumber(order.order_number);
    setTrackingOpen(true);
  }

  async function handlePlaceOrder() {
    if (detailedCart.length === 0 || placing || !restaurant) return;
    setPlacing(true);
    if (!orderTokenRef.current) {
      orderTokenRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    }
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurant_id: restaurant.id,
          order_type: orderType,
          table_number:
            orderType === 'dine_in' && !isRoomService ? tableNumber.trim() || undefined : undefined,
          room_number: isRoomService ? roomNumber.trim() || undefined : undefined,
          customer_name: customerName.trim() || undefined,
          notes: orderNote.trim() || undefined,
          client_token: orderTokenRef.current,
          items: detailedCart.map(line => ({
            item_id: line.item_id,
            quantity: line.quantity,
            unit_price: line.item.price,
            notes: line.note.trim() || undefined,
          })),
        }),
      });
      if (response.ok) {
        const data = await response.json();
        const saved: SavedOrder = {
          id: data.id,
          order_number: data.order_number,
          status: data.status || 'PENDING',
          ts: Date.now(),
        };
        orderTokenRef.current = null;
        setSavedOrder(saved);
        try {
          localStorage.setItem(`qr_order_${slug}`, JSON.stringify(saved));
        } catch {
          // ignore storage errors
        }
        setCart([]);
        setOrderNote('');
        setCartOpen(false);
        openTracking(saved);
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

  async function submitRating() {
    if (!restaurant || rating < 1 || ratingBusy || !tracked) return;
    setRatingBusy(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurant_id: restaurant.id,
          rating,
          comment: ratingComment.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error('failed');
      setRatingSent(true);
      setRated(true);
      try {
        localStorage.setItem(`qr_rated_${tracked.id}`, '1');
      } catch {
        // ignore
      }
      showSuccess(t('thanksFeedback'));
    } catch {
      showError('Could not send feedback. Try again?');
    } finally {
      setRatingBusy(false);
    }
  }

  function reorder() {
    if (!tracked) return;
    let added = 0;
    setCart(prev => {
      const next = prev.map(c => ({ ...c }));
      tracked.items.forEach(line => {
        const it = itemIndex.get(line.item_id);
        if (!it || it.is_available === 0) return;
        const existing = next.find(c => c.item_id === line.item_id);
        if (existing) {
          existing.quantity = Math.min(99, existing.quantity + line.quantity);
        } else {
          next.push({
            item_id: line.item_id,
            quantity: Math.min(99, line.quantity),
            note: line.notes || '',
          });
        }
        added += line.quantity;
      });
      return next;
    });
    if (added === 0) {
      showError('Those dishes aren’t available right now.');
      return;
    }
    setTrackingOpen(false);
    setCartOpen(true);
    showSuccess(`${t('orderAgain')} · ${added} ${t('itemsLabel')}`);
  }

  // ── Loading / not-found states ───────────────────────────────────────────────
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
          <p className="mt-2 text-sm leading-relaxed text-ink/60">
            We couldn&apos;t find a menu for “{slug}”. Double-check the QR code or ask your server.
          </p>
        </div>
      </div>
    );
  }

  // ── Item card ────────────────────────────────────────────────────────────────
  const renderItemCard = (item: Item, idx: number) => {
    const inCart = detailedCart.find(c => c.item_id === item.id);
    const allergens = parseList(item.allergens);
    const dietary = parseList(item.dietary_tags);
    const gradient = TILE_GRADIENTS[hashString(item.name) % TILE_GRADIENTS.length];
    const soldOut = item.is_available === 0;
    const loc = itemText(item, lang);
    const initial = dishInitial(loc.name);

    return (
      <article
        key={item.id}
        className={`card card-hover relative rounded-[1.6rem] p-3.5 sm:p-4 animate-fade-in-up ${
          soldOut ? 'opacity-60' : ''
        }`}
        style={{ animationDelay: `${Math.min(idx * 45, 360)}ms` }}
      >
        <div className="flex gap-3 sm:gap-3.5">
          <button
            type="button"
            onClick={() => openDetail(item)}
            aria-label={`${loc.name} · ${money(item.price || 0)}`}
            className="relative shrink-0 self-start overflow-hidden rounded-[1.3rem] transition active:scale-95"
          >
            {item.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- dynamic uploads and dish photos are served through the uploads proxy
              <img
                src={item.photo_url}
                alt=""
                loading="lazy"
                className="h-[68px] w-[68px] rounded-[1.3rem] object-cover shadow-[0_10px_22px_-12px_rgba(11,11,12,0.4)] sm:h-[80px] sm:w-[80px]"
              />
            ) : (
              <span
                className="flex h-[68px] w-[68px] items-center justify-center rounded-[1.3rem] shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_10px_22px_-12px_rgba(11,11,12,0.4)] sm:h-[80px] sm:w-[80px]"
                style={{ background: gradient }}
              >
                <span className="font-serif text-[2rem] italic leading-none text-white/95 drop-shadow-sm">
                  {initial}
                </span>
              </span>
            )}
            {item.is_featured === 1 && (
              <span className="absolute -end-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-lime shadow-md ring-2 ring-paper">
                <Sparkles className="h-3 w-3" />
              </span>
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => openDetail(item)}
                className="min-w-0 text-start"
              >
                <h3 className="text-[15.5px] font-bold leading-tight tracking-[-0.01em]">
                  {loc.name}
                </h3>
              </button>
              <span
                dir="ltr"
                className="shrink-0 text-[15.5px] font-bold tracking-tight tabular-nums"
              >
                {money(item.price || 0)}
              </span>
            </div>
            {loc.description && (
              <button
                type="button"
                onClick={() => openDetail(item)}
                className="mt-1 block w-full text-start"
              >
                <span className="line-clamp-2 text-[13px] leading-snug text-ink/60">
                  {loc.description}
                </span>
              </button>
            )}

            <div className="mt-2 flex flex-wrap items-end justify-between gap-x-2 gap-y-2">
              <div className="flex flex-wrap items-center gap-1">
                {dietary.map(d => (
                  <span
                    key={d}
                    className="rounded-full bg-lime/70 px-2 py-0.5 text-[10.5px] font-semibold capitalize text-ink"
                  >
                    {d.replace(/-/g, ' ')}
                  </span>
                ))}
                {allergens.map(a => (
                  <span
                    key={a}
                    className="rounded-full bg-coral-soft px-2 py-0.5 text-[10.5px] font-semibold text-[#b13217]"
                  >
                    {a}
                  </span>
                ))}
                {item.is_featured === 1 && !soldOut && hasOrdering && (
                  <span className="inline-flex items-center gap-1 px-1 font-mono text-[9px] uppercase tracking-[0.1em] text-ink/60">
                    <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> {t('chefPickLabel')}
                  </span>
                )}
              </div>

              {hasOrdering && (
                <div className="ms-auto shrink-0">
                  {soldOut ? (
                    <span className="chip chip-glass chip-mono text-ink/60">{t('soldOut')}</span>
                  ) : inCart ? (
                    <div className="flex items-center gap-1 rounded-full bg-ink p-1 pl-1.5 text-paper">
                      <button
                        onClick={() => decrement(item.id)}
                        className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 active:scale-90"
                        aria-label={`− ${loc.name}`}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-5 text-center text-sm font-bold text-lime" dir="ltr">
                        {inCart.quantity}
                      </span>
                      <button
                        onClick={() => increment(item.id)}
                        className="flex h-10 w-10 items-center justify-center rounded-full bg-lime text-ink transition hover:bg-white active:scale-90"
                        aria-label={`+ ${loc.name}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => addToCart(item)}
                      className="flex h-10 items-center gap-1.5 rounded-full bg-lime px-4 text-[13px] font-bold text-ink ring-1 ring-ink/80 transition hover:bg-ink hover:text-lime active:scale-95"
                    >
                      <Plus className="h-3.5 w-3.5" /> {t('add')}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  };

  const trackedCurrency = tracked?.restaurant?.currency || currency;
  const status = tracked?.status || 'PENDING';
  const statusIndex = TRACK_STEPS.findIndex(s => s.id === status);
  const trackingHeadingNumber =
    tracked?.order_number !== undefined ? tracked.order_number : trackingNumber;

  return (
    <div
      dir={rtl ? 'rtl' : 'ltr'}
      lang={lang}
      className="menu-template min-h-screen bg-paper text-ink"
      data-template={restaurant.template || 'glass'}
    >
      {/* Sticky glass header */}
      <header className="sticky top-0 z-30 border-b border-ink/[0.06] bg-paper/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {restaurant.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- dynamic uploads and dish photos are served through the uploads proxy
              <img
                src={restaurant.logo_url}
                alt=""
                className="h-9 w-9 shrink-0 rounded-[30%] object-cover shadow-md"
              />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[30%] bg-ink text-sm font-bold text-lime shadow-md">
                {restaurant.name?.slice(0, 1)?.toUpperCase() || 'Q'}
              </span>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-bold leading-tight tracking-[-0.01em]">
                {restaurant.name}
              </h1>
              <p className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/60">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    hasOrdering || !orderingEnabled ? 'bg-lime animate-pulse-dot' : 'bg-coral'
                  }`}
                />
                {MODE_LABEL[mode] || t('menu')}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {supportedLangs.length > 1 && (
              <div className="relative" ref={langRef}>
                <button
                  onClick={() => setLangOpen(v => !v)}
                  aria-label={t('language')}
                  aria-expanded={langOpen}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-ink/10 bg-white/60 px-3 text-[12px] font-bold text-ink/70 transition hover:bg-white active:scale-95"
                >
                  <Globe className="h-4 w-4" />
                  {lang.toUpperCase()}
                </button>
                {langOpen && (
                  <div className="absolute end-0 top-12 z-40 max-h-[60vh] w-44 overflow-y-auto rounded-2xl border border-ink/10 bg-paper-2 p-1.5 shadow-2xl animate-pop-in">
                    {supportedLangs.map(code => (
                      <button
                        key={code}
                        onClick={() => {
                          setLang(code);
                          setLangOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-start text-[13px] font-medium transition ${
                          lang === code ? 'bg-ink text-lime' : 'text-ink/70 hover:bg-ink/5'
                        }`}
                      >
                        <span>{languageMeta(code).label}</span>
                        {lang === code && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {hasOrdering ? (
              <button
                onClick={() => setCartOpen(true)}
                className="relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-ink px-3.5 text-[13px] font-semibold text-paper transition hover:bg-ink-2 active:scale-95"
              >
                <ShoppingBag className="h-4 w-4 text-lime" />
                <span className="hidden min-[380px]:inline">{t('cart')}</span>
                {cartCount > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-lime px-1 text-[11px] font-bold text-ink animate-pop-in" dir="ltr">
                    {cartCount}
                  </span>
                )}
              </button>
            ) : (
              <span className="chip chip-glass chip-mono">{t('viewOnly')}</span>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 pb-32">
        {/* Hero cover */}
        <section className="glass-dark sheen relative mt-4 overflow-hidden rounded-[2rem] px-6 py-7 sm:px-8 sm:py-9">
          {restaurant.hero_image_url && (
            // eslint-disable-next-line @next/next/no-img-element -- dynamic uploads and dish photos are served through the uploads proxy
            <img
              src={restaurant.hero_image_url}
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-40"
            />
          )}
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
              <UtensilsCrossed className="h-3 w-3" /> {activeMenu?.title || t('menu')}
            </span>
            <h2 className="mt-4 max-w-md text-[2rem] font-bold leading-[0.98] tracking-[-0.04em] text-white sm:text-[2.6rem]">
              {restaurant.name}
              <span className="serif-italic font-normal text-lime">.</span>
            </h2>
            {restaurant.description ? (
              <p className="mt-2.5 max-w-md text-[13.5px] leading-relaxed text-white/60">
                {restaurant.description}
              </p>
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
                <span className="chip border border-white/10 bg-white/10 text-white/80" dir="ltr">
                  {restaurant.phone}
                </span>
              )}
              <span className="chip border border-white/10 bg-white/10 text-white/80">
                <Clock className="h-3 w-3" />
                {hasOrdering
                  ? orderType === 'dine_in'
                    ? t('dineIn')
                    : orderType === 'pickup'
                      ? t('pickup')
                      : t('delivery')
                  : orderingEnabled
                    ? t('viewOnly')
                    : t('viewOnly')}
              </span>
              {savedOrder && (
                <button
                  onClick={() => openTracking(savedOrder)}
                  className="chip border border-lime/30 bg-lime/15 font-semibold text-lime transition hover:bg-lime/25 active:scale-95"
                >
                  <Clock className="h-3 w-3" /> {t('trackOrderLabel')}
                  <span dir="ltr">#{savedOrder.order_number}</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Table-side service bar */}
        {hasOrdering && (
          <div className="mt-3 flex items-stretch gap-2 rounded-2xl border border-ink/[0.07] bg-white/55 p-1.5 backdrop-blur animate-fade-in-up">
            <div className="hidden flex-col justify-center px-2.5 sm:flex">
              <span className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink/60">
                <BellRing className="h-3.5 w-3.5" /> {t('serviceTitle')}
              </span>
              {tableNumber.trim() && (
                <span className="mt-0.5 text-[12px] font-semibold text-ink/70">
                  {isRoomService ? t('room') : t('table')} {tableNumber.trim()}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => openService('waiter')}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ink px-3 text-[12.5px] font-bold text-paper transition hover:bg-ink-2 active:scale-95"
            >
              <BellRing className="h-3.5 w-3.5 text-lime" /> {t('callWaiter')}
            </button>
            <button
              type="button"
              onClick={() => openService('bill')}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-ink/10 bg-white/70 px-3 text-[12.5px] font-bold text-ink/70 transition hover:bg-white active:scale-95"
            >
              <Receipt className="h-3.5 w-3.5" /> {t('requestBill')}
            </button>
          </div>
        )}

        {/* Ordering paused banner */}
        {orderingEnabled && !acceptingOrders && (
          <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-coral/25 bg-coral-soft/70 px-4 py-3 text-[12.5px] font-medium leading-snug text-[#8f2d17] animate-fade-in-up">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t('closed')}</span>
          </div>
        )}

        {/* Multiple menus → tabs */}
        {menus.length > 1 && (
          <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
            {menus.map(m => (
              <button
                key={m.id}
                onClick={() => switchMenu(m.id)}
                aria-pressed={m.id === activeMenu?.id}
                className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-[13px] font-semibold transition active:scale-95 ${
                  m.id === activeMenu?.id
                    ? 'bg-ink text-lime shadow-md'
                    : 'border border-ink/10 bg-white/60 text-ink/65 hover:bg-white'
                }`}
              >
                {m.title}
              </button>
            ))}
          </div>
        )}

        {/* Search + chips (sticky) */}
        <div className="sticky top-16 z-20 -mx-4 mt-4 bg-paper/85 px-4 pb-3 pt-1 backdrop-blur-xl">
          <div className="relative">
            <Search className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/60" />
            <input
              type="search"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder={t('search')}
              aria-label={t('search')}
              className="input-field !rounded-full !py-3 !ps-11 !pe-4"
            />
            {hasSearch && (
              <button
                onClick={() => setSearchTerm('')}
                aria-label={t('clearSearch')}
                className="absolute end-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-ink/60 transition hover:bg-ink/5 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            )}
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
                {t('all')}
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

          {!hasSearch && (dietaryOptions.length > 0 || allergenOptions.length > 0) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                onClick={() => setChefOnly(v => !v)}
                aria-pressed={chefOnly}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold transition active:scale-95 ${
                  chefOnly
                    ? 'border-ink bg-ink text-lime'
                    : 'border-ink/10 bg-white/60 text-ink/65 hover:bg-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" /> {t('chefPickLabel')}
              </button>
              <button
                onClick={() => setFilterOpen(v => !v)}
                aria-expanded={filterOpen}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold transition active:scale-95 ${
                  filterOpen || filterCount > 0
                    ? 'border-ink bg-ink text-lime'
                    : 'border-ink/10 bg-white/60 text-ink/65 hover:bg-white'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" /> {t('filters')}
                {filterCount > 0 && (
                  <span
                    className={`flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                      filterOpen || filterCount > 0
                        ? 'bg-lime text-ink'
                        : 'bg-ink text-lime'
                    }`}
                    dir="ltr"
                  >
                    {filterCount}
                  </span>
                )}
              </button>
              {filterCount > 0 && (
                <button
                  onClick={clearAllFilters}
                  className="ms-auto inline-flex min-h-10 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-semibold text-ink/60 transition hover:text-ink active:scale-95"
                >
                  <X className="h-3 w-3" /> {t('clearFilters')}
                </button>
              )}
            </div>
          )}

          {filterOpen && !hasSearch && (
            <div className="mt-2.5 space-y-3 rounded-2xl border border-ink/[0.07] bg-white/65 p-3.5 animate-fade-in-up">
              {dietaryOptions.length > 0 && (
                <div>
                  <p className="label !mb-1.5">{t('dietaryLabel')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {dietaryOptions.map(tag => {
                      const on = activeTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          onClick={() => toggleTag(tag)}
                          aria-pressed={on}
                          className={`inline-flex min-h-10 items-center gap-1 rounded-full border px-3.5 text-[12px] font-semibold capitalize transition active:scale-95 ${
                            on
                              ? 'border-ink bg-lime text-ink'
                              : 'border-ink/10 bg-white/70 text-ink/65 hover:bg-white'
                          }`}
                        >
                          {on && <Check className="h-3 w-3" />}
                          {tag.replace(/-/g, ' ')}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {allergenOptions.length > 0 && (
                <div>
                  <p className="label !mb-1.5">{t('avoidLabel')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {allergenOptions.map(a => {
                      const on = avoidAllergens.some(x => x.toLowerCase() === a.toLowerCase());
                      return (
                        <button
                          key={a}
                          onClick={() => toggleAvoid(a)}
                          aria-pressed={on}
                          className={`inline-flex min-h-10 items-center gap-1 rounded-full border px-3.5 text-[12px] font-semibold capitalize transition active:scale-95 ${
                            on
                              ? 'border-[#b13217] bg-coral-soft text-[#b13217]'
                              : 'border-ink/10 bg-white/70 text-ink/65 hover:bg-white'
                          }`}
                        >
                          {on && <X className="h-3 w-3" />}
                          {a.replace(/-/g, ' ')}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Menu content */}
        <main className="mt-4 space-y-8">
          {isFiltering && visibleItems.length === 0 && (
            <div className="card rounded-[2rem] px-6 py-16 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[30%] bg-ink text-lime">
                <SearchX className="h-7 w-7" />
              </div>
              <p className="mt-4 text-lg font-bold tracking-tight">{t('noResults')}</p>
              <p className="mt-1 text-sm text-ink/60">{t('noResultsHint')}</p>
              <button onClick={clearAllFilters} className="btn-dark btn-sm mt-4">
                {hasSearch ? t('clearSearch') : t('clearFilters')}
              </button>
            </div>
          )}

          {!isFiltering && filteredItems.length === 0 && (
            <div className="card rounded-[2rem] px-6 py-16 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[30%] bg-ink text-lime">
                <UtensilsCrossed className="h-7 w-7" />
              </div>
              <p className="mt-4 text-lg font-bold tracking-tight">{t('menuUpdating')}</p>
              <p className="mt-1 text-sm text-ink/60">{t('menuUpdatingHint')}</p>
            </div>
          )}

          {isFiltering && visibleItems.length > 0 && (
            <section>
              <div className="mb-3 flex items-end justify-between gap-3">
                <h2 className="min-w-0 text-xl font-bold tracking-[-0.02em]">
                  {hasSearch ? (
                    <>
                      {t('resultsFor')}{' '}
                      <span className="serif-italic font-normal">“{searchTerm.trim()}”</span>
                    </>
                  ) : selectedCategory ? (
                    categoryName(selectedCategory)
                  ) : chefOnly ? (
                    t('chefsPicks')
                  ) : (
                    t('menu')
                  )}
                </h2>
                <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-ink/60">
                  {visibleItems.length} {hasSearch ? t('found') : t('dishes')}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {visibleItems.map((item, idx) => renderItemCard(item, idx))}
              </div>
            </section>
          )}

          {!isFiltering && filteredItems.length > 0 && (
            <>
              {categories.map((cat, ci) => {
                const catItems = visibleForCategory(cat.id);
                if (catItems.length === 0) return null;
                return (
                  <section key={cat.id}>
                    <div className="mb-3 flex items-end justify-between gap-3">
                      <h2 className="flex items-baseline gap-2 text-2xl font-bold tracking-[-0.03em]">
                        <span className="font-mono text-[11px] font-medium text-ink/60">
                          {String(ci + 1).padStart(2, '0')}
                        </span>
                        {cat.name}
                      </h2>
                      <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-ink/60">
                        {catItems.length} {t('dishes')}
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
                  <div className="mb-3 flex items-end justify-between gap-3">
                    <h2 className="text-2xl font-bold tracking-[-0.03em]">{t('menu')}</h2>
                    <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-ink/60">
                      {uncategorized.length} {t('dishes')}
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {uncategorized.map((item, idx) => renderItemCard(item, idx))}
                  </div>
                </section>
              )}
            </>
          )}

          {/* Footer */}
          <footer className="space-y-3 pb-2">
            {restaurant.google_review_url && (
              <div className="card flex flex-col items-center gap-2 rounded-[1.8rem] px-5 py-5 text-center sm:flex-row sm:justify-between sm:text-start">
                <div>
                  <p className="text-[14px] font-bold tracking-tight">{t('rateTitle')}</p>
                  <p className="mt-0.5 text-[12px] text-ink/60">{t('rateSubtitle')}</p>
                </div>
                <a
                  href={restaurant.google_review_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-dark btn-sm shrink-0"
                >
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {t('rateGoogle')}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
            <p className="text-center text-[11px] leading-relaxed text-ink/60">{t('allergensNote')}</p>
            <p className="text-center font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
              {restaurant.name} · {t('menu')} by QRMenu
            </p>
          </footer>
        </main>
      </div>

      {/* Floating cart bar */}
      {hasOrdering && cartCount > 0 && !cartOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-paper via-paper/90 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-8">
          <button
            onClick={() => setCartOpen(true)}
            className="glass-dark mx-auto flex w-full max-w-3xl items-center justify-between gap-3 rounded-full py-2.5 pe-3 ps-2.5 text-white transition active:scale-[0.99] animate-fade-in-up hover:shadow-2xl"
          >
            <span className="flex items-center gap-3">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-full bg-lime text-sm font-bold text-ink"
                dir="ltr"
              >
                {cartCount}
              </span>
              <span className="text-start">
                <span className="block text-[14px] font-bold leading-tight">{t('viewOrder')}</span>
                <span className="block text-[10px] text-white/60">
                  {cartCount} {t('itemsLabel')} · {t('readyWhenYouAre')}
                </span>
              </span>
            </span>
            <span
              dir="ltr"
              className="flex items-center gap-2 rounded-full bg-lime px-4 py-2.5 text-sm font-bold text-ink"
            >
              {money(subtotal)}
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>
        </div>
      )}

      {/* Cart drawer / bottom sheet */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch">
          <div
            className="absolute inset-0 bg-ink/50 backdrop-blur-sm animate-in"
            onClick={() => setCartOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('yourOrder')}
            className="animate-sheet-up relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[2rem] bg-paper shadow-2xl sm:h-full sm:max-h-none sm:w-[430px] sm:rounded-none sm:rounded-s-[2rem]"
          >
            <div className="flex items-center justify-between px-5 pb-3 pt-5">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
                  {restaurant.name}
                </p>
                <h2 className="text-2xl font-bold tracking-[-0.03em]">
                  <span className="serif-italic font-normal">{t('yourOrder')}</span>
                </h2>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/10 bg-white/60 transition hover:bg-ink hover:text-paper"
                aria-label={t('close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-2">
              {detailedCart.length === 0 ? (
                <div className="py-12 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[30%] bg-ink text-lime">
                    <ShoppingBag className="h-7 w-7" />
                  </div>
                  <p className="mt-4 text-lg font-bold tracking-tight">{t('emptyCartTitle')}</p>
                  <p className="mt-1 text-sm text-ink/60">{t('emptyCartHint')}</p>
                  <button onClick={() => setCartOpen(false)} className="btn-primary btn-sm mt-5">
                    {t('backToMenu')}
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <p className="label">{t('howEating')}</p>
                    <div className="grid grid-cols-3 gap-1 rounded-full bg-ink/[0.06] p-1">
                      {ORDER_TYPES.map(({ id: typeId, key, Icon }) => (
                        <button
                          key={typeId}
                          onClick={() => setOrderType(typeId)}
                          className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full px-2 text-[12px] font-semibold transition ${
                            orderType === typeId
                              ? 'bg-ink text-lime shadow'
                              : 'text-ink/60 hover:text-ink'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {t(key)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {detailedCart.map(c => {
                      const loc = itemText(c.item, lang);
                      return (
                        <div key={c.item_id} className="card rounded-[1.4rem] p-3">
                          <div className="flex items-center gap-3">
                            <span
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                              style={{
                                background:
                                  TILE_GRADIENTS[hashString(c.item.name) % TILE_GRADIENTS.length],
                              }}
                            >
                              <span className="font-serif text-xl italic leading-none text-white/95">
                                {dishInitial(loc.name)}
                              </span>
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13.5px] font-bold leading-tight">
                                {loc.name}
                              </p>
                              <p className="text-xs text-ink/60">
                                <span dir="ltr">{money(c.item.price)}</span> {t('each')}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1 rounded-full bg-ink p-1 text-paper">
                              <button
                                onClick={() => decrement(c.item_id)}
                                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition active:scale-90"
                                aria-label={`− ${loc.name}`}
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span
                                className="w-4 text-center text-xs font-bold text-lime"
                                dir="ltr"
                              >
                                {c.quantity}
                              </span>
                              <button
                                onClick={() => increment(c.item_id)}
                                className="flex h-10 w-10 items-center justify-center rounded-full bg-lime text-ink transition active:scale-90"
                                aria-label={`+ ${loc.name}`}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <input
                            type="text"
                            value={c.note}
                            onChange={e => setLineNote(c.item_id, e.target.value)}
                            maxLength={200}
                            placeholder={t('notePlaceholderShort')}
                            aria-label={`${t('orderNote')} · ${loc.name}`}
                            className="mt-2.5 h-10 w-full rounded-xl border border-ink/10 bg-white/60 px-3 text-base text-ink placeholder:text-ink/60 focus:border-ink focus:bg-white focus:outline-none focus:ring-4 focus:ring-lime/50 sm:text-[12.5px]"
                          />
                        </div>
                      );
                    })}
                  </div>

                  {suggestions.length > 0 && (
                    <div>
                      <p className="label">{t('goesWell')}</p>
                      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                        {suggestions.map(it => {
                          const loc = itemText(it, lang);
                          return (
                            <button
                              key={it.id}
                              type="button"
                              onClick={() => addToCart(it)}
                              className="flex shrink-0 items-center gap-2 rounded-2xl border border-ink/10 bg-white/70 py-1.5 pe-3 ps-1.5 text-start transition hover:bg-white active:scale-95"
                            >
                              {it.photo_url ? (
                                // eslint-disable-next-line @next/next/no-img-element -- dynamic uploads and dish photos are served through the uploads proxy
                                <img
                                  src={it.photo_url}
                                  alt=""
                                  loading="lazy"
                                  className="h-9 w-9 rounded-xl object-cover"
                                />
                              ) : (
                                <span
                                  className="flex h-9 w-9 items-center justify-center rounded-xl"
                                  style={{
                                    background:
                                      TILE_GRADIENTS[hashString(it.name) % TILE_GRADIENTS.length],
                                  }}
                                >
                                  <span className="font-serif text-base italic leading-none text-white/95">
                                    {dishInitial(loc.name)}
                                  </span>
                                </span>
                              )}
                              <span className="min-w-0">
                                <span className="block max-w-[9.5rem] truncate text-[12px] font-bold leading-tight">
                                  {loc.name}
                                </span>
                                <span
                                  className="block text-[11px] font-medium leading-tight text-ink/60"
                                  dir="ltr"
                                >
                                  + {money(it.price || 0)}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="cust-name" className="label">
                        {t('name')}{' '}
                        <span className="normal-case tracking-normal text-ink/60">
                          ({t('optional')})
                        </span>
                      </label>
                      <input
                        id="cust-name"
                        type="text"
                        autoComplete="given-name"
                        value={customerName}
                        onChange={e => setCustomerName(e.target.value)}
                        placeholder={t('name')}
                        maxLength={80}
                        className="input-field"
                      />
                    </div>
                    {isRoomService ? (
                      <div>
                        <label htmlFor="cust-room" className="label">
                          {t('room')}{' '}
                          <span className="normal-case tracking-normal text-ink/60">
                            ({t('optional')})
                          </span>
                        </label>
                        <input
                          id="cust-room"
                          type="text"
                          inputMode="numeric"
                          value={roomNumber}
                          onChange={e => setRoomNumber(e.target.value)}
                          placeholder="304"
                          maxLength={20}
                          className="input-field"
                        />
                      </div>
                    ) : orderType === 'dine_in' ? (
                      <div>
                        <label htmlFor="cust-table" className="label">
                          {t('table')}{' '}
                          <span className="normal-case tracking-normal text-ink/60">
                            ({t('optional')})
                          </span>
                        </label>
                        <input
                          id="cust-table"
                          type="text"
                          inputMode="numeric"
                          value={tableNumber}
                          onChange={e => setTableNumber(e.target.value)}
                          placeholder="12"
                          maxLength={20}
                          className="input-field"
                        />
                      </div>
                    ) : null}
                  </div>

                  <div>
                    <label htmlFor="order-note" className="label">
                      {t('orderNote')}{' '}
                      <span className="normal-case tracking-normal text-ink/60">
                        ({t('optional')})
                      </span>
                    </label>
                    <textarea
                      id="order-note"
                      value={orderNote}
                      onChange={e => setOrderNote(e.target.value)}
                      rows={2}
                      maxLength={500}
                      placeholder={t('orderNotePlaceholder')}
                      className="input-field resize-none"
                    />
                  </div>
                </>
              )}
            </div>

            {detailedCart.length > 0 && (
              <div className="border-t border-ink/[0.07] bg-white/50 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur">
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="text-ink/60">{t('subtotal')}</span>
                  <span className="text-lg font-bold tracking-tight" dir="ltr">
                    {money(subtotal)}
                  </span>
                </div>
                <button
                  onClick={handlePlaceOrder}
                  disabled={placing}
                  className="btn-primary w-full py-4 text-[15px] disabled:opacity-60"
                >
                  {placing ? (
                    <>
                      <svg className="h-4 w-4 animate-spin-slow" viewBox="0 0 24 24" fill="none">
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        />
                        <path
                          className="opacity-80"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                        />
                      </svg>
                      {t('sending')}
                    </>
                  ) : (
                    <>
                      {t('placeOrder')} · <span dir="ltr">{money(subtotal)}</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
                <p className="mt-2.5 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-ink/60">
                  {t('payAtCounter')}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Order tracking + confirmation sheet */}
      {trackingOpen && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/55 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div
            className="absolute inset-0"
            onClick={() => setTrackingOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('orderStatus')}
            className="card animate-sheet-up relative max-h-[93dvh] w-full max-w-md overflow-y-auto rounded-t-[2.2rem] p-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[2.2rem] sm:p-8 sm:animate-pop-in"
          >
            <button
              onClick={() => setTrackingOpen(false)}
              aria-label={t('close')}
              className="absolute end-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-ink/10 bg-white/60 transition hover:bg-ink hover:text-paper"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="text-center">
              <span
                className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full shadow-[0_16px_36px_-12px_rgba(160,205,30,0.9)] ring-1 ring-ink/80 ${
                  status === 'CANCELLED' ? 'bg-coral-soft text-[#b13217]' : 'bg-lime text-ink'
                }`}
              >
                {status === 'CANCELLED' ? (
                  <X className="h-7 w-7" strokeWidth={3} />
                ) : (
                  <Check className="h-7 w-7" strokeWidth={3} />
                )}
              </span>
              <p className="mt-4 truncate font-mono text-[10px] uppercase tracking-[0.18em] text-ink/60">
                {restaurant.name} · {t('orderStatus')}
              </p>
              <h2 className="mt-1.5 text-3xl font-bold tracking-[-0.04em]">
                <span className="serif-italic font-normal">#{trackingHeadingNumber}</span>
              </h2>
              <p className="mt-2 text-[13px] leading-relaxed text-ink/60">
                {status === 'CANCELLED'
                  ? t('cancelled')
                  : status === 'COMPLETED'
                    ? t('completed')
                    : t('kitchenHasTicket')}
              </p>
            </div>

            {!tracked ? (
              <div className="mt-6 space-y-2.5">
                <div className="skeleton mx-auto h-1.5 w-full rounded-full" />
                <div className="skeleton mt-5 h-12 w-full rounded-2xl" />
                <div className="skeleton h-12 w-full rounded-2xl" />
                <div className="skeleton h-10 w-2/3 rounded-2xl" />
              </div>
            ) : (
              <>
                {status !== 'CANCELLED' && (
                  <div className="mt-5 grid grid-cols-3 gap-1.5">
                    {TRACK_STEPS.map((s, i) => {
                      const done = statusIndex >= i;
                      const current = statusIndex === i;
                      return (
                        <div key={s.id}>
                          <div
                            className={`h-1.5 rounded-full transition-colors duration-500 ${
                              done ? 'bg-lime' : 'bg-ink/10'
                            } ${current && status !== 'COMPLETED' ? 'animate-pulse' : ''}`}
                          />
                          <p
                            className={`mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em] ${
                              current
                                ? 'font-semibold text-ink'
                                : done
                                  ? 'text-ink/60'
                                  : 'text-ink/60'
                            }`}
                          >
                            {t(s.key)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-5 space-y-2 rounded-2xl border border-ink/[0.07] bg-white/55 p-3.5">
                  {tracked.items.map((line, i) => (
                    <div key={`${line.item_id}-${i}`} className="flex items-start justify-between gap-3 text-[13px]">
                      <div className="min-w-0">
                        <p className="font-semibold leading-snug">
                          <span className="text-ink/60" dir="ltr">
                            {line.quantity}×
                          </span>{' '}
                          {line.name}
                        </p>
                        {line.notes && (
                          <p className="mt-0.5 text-[11.5px] italic leading-snug text-ink/60">
                            “{line.notes}”
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums text-ink/70" dir="ltr">
                        {formatMoney(line.line_total, trackedCurrency)}
                      </span>
                    </div>
                  ))}
                  <div className="mt-1 flex items-center justify-between border-t border-ink/[0.07] pt-2.5 text-sm">
                    <span className="font-semibold">{t('subtotal')}</span>
                    <span className="text-base font-bold" dir="ltr">
                      {formatMoney(tracked.total_amount, trackedCurrency)}
                    </span>
                  </div>
                  {(tracked.table_number || tracked.room_number) && (
                    <p className="pt-0.5 text-start text-[11.5px] text-ink/60">
                      {tracked.table_number
                        ? `${t('table')} ${tracked.table_number}`
                        : `${t('room')} ${tracked.room_number}`}
                    </p>
                  )}
                </div>

                {status === 'COMPLETED' && (
                  <div className="mt-4 rounded-2xl border border-ink/[0.07] bg-white/60 p-4 text-center">
                    {!(rated || ratingSent) ? (
                      <>
                        <p className="text-[15px] font-bold tracking-tight">{t('rateTitle')}</p>
                        <p className="mt-0.5 text-[12px] text-ink/60">{t('rateSubtitle')}</p>
                        <div
                          className="mt-1.5 flex justify-center gap-0.5"
                          role="radiogroup"
                          aria-label={t('rateTitle')}
                        >
                          {[1, 2, 3, 4, 5].map(n => (
                            <button
                              key={n}
                              onClick={() => setRating(n)}
                              role="radio"
                              aria-checked={rating >= n}
                              aria-label={`${n} / 5`}
                              className="flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-ink/5 active:scale-90"
                            >
                              <Star
                                className={`h-6 w-6 transition ${
                                  rating >= n
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-ink/20'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                        {rating > 0 && (
                          <div className="mt-2 animate-fade-in-up">
                            <textarea
                              value={ratingComment}
                              onChange={e => setRatingComment(e.target.value)}
                              rows={2}
                              maxLength={500}
                              placeholder={t('feedbackPlaceholder')}
                              className="input-field resize-none"
                            />
                            <button
                              onClick={submitRating}
                              disabled={ratingBusy}
                              className="btn-primary btn-sm mt-2 w-full disabled:opacity-60"
                            >
                              {ratingBusy ? t('sending') : t('sendFeedback')}
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-[13px] font-semibold text-ink/60">
                        {t('thanksFeedback')}
                      </p>
                    )}
                    {restaurant.google_review_url && (
                      <a
                        href={restaurant.google_review_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-outline btn-sm mt-3 w-full"
                      >
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {t('rateGoogle')}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                )}

                <div className="mt-5 space-y-2">
                  {hasOrdering && tracked.items.length > 0 && (
                    <button onClick={reorder} className="btn-dark w-full py-3.5">
                      <RotateCcw className="h-4 w-4" />
                      {t('orderAgain')}
                    </button>
                  )}
                  <button
                    onClick={() => setTrackingOpen(false)}
                    className="btn-primary w-full py-3.5"
                  >
                    {t('backToMenu')} <ArrowRight className="h-4 w-4" />
                  </button>
                  {status !== 'COMPLETED' && status !== 'CANCELLED' && (
                    <p className="flex items-center justify-center gap-1.5 pt-1 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink/60">
                      <span className="h-1.5 w-1.5 rounded-full bg-lime animate-pulse-dot" />
                      {t('statusTrack')}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Dish detail sheet */}
      {detailItem && (() => {
        const loc = itemText(detailItem, lang);
        const soldOut = detailItem.is_available === 0;
        const gradient = TILE_GRADIENTS[hashString(detailItem.name) % TILE_GRADIENTS.length];
        const allergens = parseList(detailItem.allergens);
        const dietary = parseList(detailItem.dietary_tags);
        const inCart = cart.find(c => c.item_id === detailItem.id);
        return (
          <div className="fixed inset-0 z-[55] flex items-end justify-center sm:items-center sm:p-4">
            <div
              className="absolute inset-0 bg-ink/55 backdrop-blur-sm animate-in"
              onClick={closeDetail}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={loc.name}
              className="animate-sheet-up relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[2.2rem] bg-paper shadow-2xl sm:rounded-[2.2rem] sm:animate-pop-in"
            >
              <div className="relative h-40 shrink-0 sm:h-52">
                {detailItem.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- dynamic uploads and dish photos are served through the uploads proxy
                  <img src={detailItem.photo_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center"
                    style={{ background: gradient }}
                  >
                    <span className="font-serif text-[5.5rem] italic leading-none text-white/95 drop-shadow-md">
                      {dishInitial(loc.name)}
                    </span>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/40 to-transparent" />
                {detailItem.is_featured === 1 && (
                  <span className="chip chip-lime chip-mono absolute bottom-4 start-5">
                    <Sparkles className="h-3 w-3" /> {t('chefPickLabel')}
                  </span>
                )}
                <button
                  type="button"
                  onClick={closeDetail}
                  aria-label={t('close')}
                  className="absolute end-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-ink/45 text-white backdrop-blur transition hover:bg-ink active:scale-95"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 pb-4 pt-5 sm:px-7">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 text-[1.55rem] font-bold leading-[1.05] tracking-[-0.03em]">
                    {loc.name}
                  </h2>
                  <span
                    dir="ltr"
                    className="shrink-0 pt-1 text-xl font-bold tracking-tight tabular-nums"
                  >
                    {money(detailItem.price || 0)}
                  </span>
                </div>
                {loc.description && (
                  <p className="mt-2.5 text-[14px] leading-relaxed text-ink/60">{loc.description}</p>
                )}

                {(dietary.length > 0 || allergens.length > 0) && (
                  <div className="mt-4 space-y-3">
                    {dietary.length > 0 && (
                      <div>
                        <p className="label !mb-1.5">{t('dietaryLabel')}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {dietary.map(d => (
                            <span
                              key={d}
                              className="rounded-full bg-lime/70 px-2.5 py-1 text-[11.5px] font-semibold capitalize text-ink"
                            >
                              {d.replace(/-/g, ' ')}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {allergens.length > 0 && (
                      <div>
                        <p className="label !mb-1.5">{t('allergens')}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {allergens.map(a => (
                            <span
                              key={a}
                              className="rounded-full bg-coral-soft px-2.5 py-1 text-[11.5px] font-semibold capitalize text-[#b13217]"
                            >
                              {a.replace(/-/g, ' ')}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    <p className="text-[11.5px] leading-relaxed text-ink/60">{t('allergensNote')}</p>
                  </div>
                )}

                {hasOrdering && !soldOut && (
                  <>
                    <div className="mt-5 flex items-center justify-between gap-3">
                      <span className="label !mb-0">{t('quantity')}</span>
                      <div className="flex items-center gap-1 rounded-full bg-ink p-1.5 text-paper">
                        <button
                          type="button"
                          onClick={() => setDetailQty(q => Math.max(1, q - 1))}
                          aria-label={`− ${loc.name}`}
                          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 active:scale-90"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-8 text-center text-lg font-bold text-lime" dir="ltr">
                          {detailQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDetailQty(q => Math.min(99, q + 1))}
                          aria-label={`+ ${loc.name}`}
                          className="flex h-11 w-11 items-center justify-center rounded-full bg-lime text-ink transition hover:bg-white active:scale-90"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-4">
                      <label htmlFor="detail-note" className="label">
                        {t('orderNote')}{' '}
                        <span className="normal-case tracking-normal text-ink/60">
                          ({t('optional')})
                        </span>
                      </label>
                      <textarea
                        id="detail-note"
                        value={detailNote}
                        onChange={e => setDetailNote(e.target.value.slice(0, 200))}
                        rows={2}
                        maxLength={200}
                        placeholder={t('notePlaceholderShort')}
                        className="input-field resize-none"
                      />
                    </div>
                  </>
                )}
                {soldOut && (
                  <div className="mt-5">
                    <span className="chip chip-coral chip-mono">{t('soldOut')}</span>
                  </div>
                )}
              </div>

              {hasOrdering && !soldOut && (
                <div className="border-t border-ink/[0.07] bg-white/60 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3.5 backdrop-blur sm:px-7">
                  <div className="flex items-center gap-2">
                    {inCart && (
                      <button
                        type="button"
                        onClick={removeDetailFromCart}
                        aria-label={t('remove')}
                        title={t('remove')}
                        className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border border-ink/10 bg-white/70 text-ink/60 transition hover:border-coral/40 hover:bg-coral-soft hover:text-[#b13217] active:scale-95"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={commitDetail}
                      className="btn-primary min-h-[52px] flex-1 py-3.5 text-[15px]"
                    >
                      {inCart ? t('updateOrder') : t('addToOrder')}
                      <span className="mx-1 opacity-40">·</span>
                      <span dir="ltr">{money((detailItem.price || 0) * detailQty)}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Table-side service sheet */}
      {serviceType && (
        <div className="fixed inset-0 z-[55] flex items-end justify-center sm:items-center sm:p-4">
          <div
            className="absolute inset-0 bg-ink/55 backdrop-blur-sm animate-in"
            onClick={() => {
              if (!serviceBusy) closeService();
            }}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={serviceType === 'waiter' ? t('callWaiter') : t('requestBill')}
            className="animate-sheet-up relative w-full max-w-sm rounded-t-[2.2rem] bg-paper p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[2.2rem] sm:p-7 sm:animate-pop-in"
          >
            <button
              type="button"
              onClick={closeService}
              aria-label={t('close')}
              className="absolute end-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-ink/10 bg-white/60 transition hover:bg-ink hover:text-paper active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
            {serviceSent ? (
              <div className="pt-2 text-center">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-lime text-ink ring-1 ring-ink/80 shadow-[0_16px_36px_-12px_rgba(160,205,30,0.9)]">
                  <Check className="h-7 w-7" strokeWidth={3} />
                </span>
                <h2 className="mt-4 text-2xl font-bold tracking-[-0.03em]">
                  {t('serviceSentTitle')}
                </h2>
                <p className="mx-auto mt-2 max-w-xs text-[13.5px] leading-relaxed text-ink/60">
                  {serviceSent === 'waiter' ? t('serviceSentWaiter') : t('serviceSentBill')}
                </p>
                <button
                  type="button"
                  onClick={closeService}
                  className="btn-dark mt-5 min-h-[52px] w-full py-3.5"
                >
                  {t('serviceDone')}
                </button>
              </div>
            ) : (
              <>
                <span
                  className={`flex h-14 w-14 items-center justify-center rounded-[30%] ${
                    serviceType === 'waiter' ? 'bg-lime text-ink' : 'bg-ink text-lime'
                  }`}
                >
                  {serviceType === 'waiter' ? (
                    <BellRing className="h-6 w-6" />
                  ) : (
                    <Receipt className="h-6 w-6" />
                  )}
                </span>
                <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
                  {restaurant.name} · {t('serviceTitle')}
                </p>
                <h2 className="mt-1 text-[1.7rem] font-bold leading-tight tracking-[-0.03em]">
                  {serviceType === 'waiter' ? t('callWaiter') : t('requestBill')}
                </h2>
                <p className="mt-2 text-[13.5px] leading-relaxed text-ink/60">
                  {serviceType === 'waiter' ? t('serviceWaiterDesc') : t('serviceBillDesc')}
                </p>
                <label htmlFor="svc-table" className="label mt-5">
                  {isRoomService ? t('room') : t('table')}{' '}
                  <span className="normal-case tracking-normal text-ink/60">
                    ({t('optional')})
                  </span>
                </label>
                <input
                  id="svc-table"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={serviceTable}
                  onChange={e => setServiceTable(e.target.value.slice(0, 20))}
                  placeholder={isRoomService ? '304' : '12'}
                  className="input-field"
                />
                <button
                  type="button"
                  onClick={submitService}
                  disabled={serviceBusy}
                  className="btn-primary mt-4 min-h-[52px] w-full py-3.5 text-[15px] disabled:opacity-60"
                >
                  {serviceBusy ? t('sending') : t('serviceSend')}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
