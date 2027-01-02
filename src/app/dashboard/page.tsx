'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Logo from '@/components/Logo';
import { formatMoney } from '@/lib/format';
import { playOrderChime, unlockAudio } from '@/lib/sound';
import { showSuccess, showError } from '@/lib/toast';
import {
  LayoutGrid,
  UtensilsCrossed,
  ClipboardList,
  QrCode,
  ExternalLink,
  Plus,
  LogOut,
  Store,
  ArrowUpRight,
  TrendingUp,
  Clock,
  CircleCheck,
  Sparkles,
  Receipt,
  ChevronDown,
  Bell,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface Restaurant {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  city: string | null;
  phone: string | null;
  currency?: string | null;
  accepting_orders?: number | null;
}

interface OrderLine {
  item_id: string;
  name: string;
  quantity: number;
  unit_price: number;
}

interface Order {
  id: string;
  order_number: string;
  status: string;
  total_amount: number;
  order_type: string;
  customer_name?: string | null;
  created_at: string;
  items?: OrderLine[];
}

const STATUS_STYLE: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  PREPARING: 'bg-violet-soft text-[#4a3bd6]',
  COMPLETED: 'bg-lime text-ink',
  CANCELLED: 'bg-coral-soft text-[#b13217]',
};

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function timeAgo(value: string) {
  if (!value) return '';
  const date = new Date(value.includes('T') ? value : value.replace(' ', 'T') + 'Z');
  if (Number.isNaN(date.getTime())) return value;
  const diff = Math.max(0, Date.now() - date.getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function parseOrderDate(value: string): Date | null {
  if (!value) return null;
  const d = new Date(value.includes('T') ? value : value.replace(' ', 'T') + 'Z');
  return Number.isNaN(d.getTime()) ? null : d;
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<{ id: string; email: string; name: string | null } | null>(null);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [togglingOrders, setTogglingOrders] = useState(false);
  const [soundOn, setSoundOn] = useState<boolean>(() => {
    try {
      if (typeof window === 'undefined') return true;
      return localStorage.getItem('qr_order_sound') !== '0';
    } catch {
      return true;
    }
  });
  const soundOnRef = useRef(true);
  const knownOrderIds = useRef<Set<string> | null>(null);

  // Sound preference lives in localStorage so settings + dashboard stay in sync.
  useEffect(() => {
    try {
      const on = localStorage.getItem('qr_order_sound') !== '0';
      soundOnRef.current = on;
    } catch {
      // ignore
    }
    const onSound = (e: Event) => {
      const value = (e as CustomEvent).detail !== false;
      setSoundOn(value);
      soundOnRef.current = value;
    };
    window.addEventListener('qr-order-sound', onSound);
    return () => window.removeEventListener('qr-order-sound', onSound);
  }, []);

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    soundOnRef.current = next;
    try {
      localStorage.setItem('qr_order_sound', next ? '1' : '0');
    } catch {
      // ignore
    }
    showSuccess(next ? 'New order sound is on.' : 'New order sound is muted.');
  }

  useEffect(() => {
    async function load() {
      try {
        const meRes = await fetch('/api/auth/me');
        const meData = await meRes.json();
        setUser(meData.user || null);

        const restRes = await fetch('/api/restaurants');
        const restData = await restRes.json();
        const list: Restaurant[] = restData.restaurants || [];
        setRestaurants(list);
        if (list.length > 0) setSelectedRestaurant(list[0]);
      } catch {
        setError('Failed to load dashboard');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // Load orders now, then poll quietly so the kitchen hears about new tickets.
  useEffect(() => {
    if (!selectedRestaurant) return;
    const slug = selectedRestaurant.slug;
    let cancelled = false;
    knownOrderIds.current = null;

    async function loadOrders() {
      try {
        const res = await fetch(`/api/orders/${slug}`);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        const next: Order[] = data.orders || [];
        if (knownOrderIds.current) {
          const fresh = next.filter(
            o => !knownOrderIds.current!.has(o.id) && o.status === 'PENDING'
          );
          if (fresh.length > 0 && soundOnRef.current) {
            playOrderChime();
          }
          if (fresh.length > 0) {
            showSuccess(
              fresh.length === 1
                ? `New order #${fresh[0].order_number} just landed.`
                : `${fresh.length} new orders just landed.`,
              5000
            );
          }
        }
        knownOrderIds.current = new Set(next.map(o => o.id));
        setOrders(next);
      } catch (err) {
        console.error(err);
      }
    }

    loadOrders();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') loadOrders();
    }, 8000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [selectedRestaurant]);

  // Browsers only allow audio after a user gesture — unlock on first interaction.
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  async function handleSignOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
  }

  async function handleSignOutEverywhere() {
    if (!confirm('Sign out of your account on every device?')) return;
    await fetch('/api/auth/sessions', { method: 'DELETE' });
    router.push('/');
  }

  const pending = orders.filter(o => o.status === 'PENDING').length;
  const completedOrders = orders.filter(o => o.status === 'COMPLETED');
  const revenue = completedOrders.reduce((s, o) => s + (o.total_amount || 0), 0);
  const currency = selectedRestaurant?.currency || 'USD';
  const money = (v: number) => formatMoney(v, currency);
  const acceptingOrders = selectedRestaurant ? selectedRestaurant.accepting_orders !== 0 : true;

  const dayBuckets = useMemo(() => {
    const days: { key: string; label: string; total: number; count: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      days.push({
        key,
        label: d.toLocaleDateString('en', { weekday: 'short' }).slice(0, 2),
        total: 0,
        count: 0,
      });
    }
    const map = new Map(days.map(d => [d.key, d]));
    orders.forEach(o => {
      if (o.status === 'CANCELLED') return;
      const dt = parseOrderDate(o.created_at);
      if (!dt) return;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      const bucket = map.get(key);
      if (bucket) {
        bucket.total += o.total_amount || 0;
        bucket.count += 1;
      }
    });
    return days;
  }, [orders]);

  const maxDay = Math.max(1, ...dayBuckets.map(d => d.total));
  const weekRevenue = dayBuckets.reduce((s, d) => s + d.total, 0);
  const weekOrders = dayBuckets.reduce((s, d) => s + d.count, 0);
  const avgOrder = completedOrders.length > 0 ? revenue / completedOrders.length : 0;

  const topDishes = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    orders.forEach(o => {
      if (o.status === 'CANCELLED') return;
      (o.items || []).forEach(it => {
        const key = it.item_id || it.name;
        const cur = map.get(key) || { name: it.name, qty: 0, revenue: 0 };
        cur.qty += it.quantity;
        cur.revenue += it.quantity * it.unit_price;
        map.set(key, cur);
      });
    });
    return Array.from(map.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [orders]);

  const peakHour = useMemo(() => {
    const counts = new Array<number>(24).fill(0);
    orders.forEach(o => {
      if (o.status === 'CANCELLED') return;
      const dt = parseOrderDate(o.created_at);
      if (dt) counts[dt.getHours()] += 1;
    });
    let best = -1;
    let bestCount = 0;
    counts.forEach((c, h) => {
      if (c > bestCount) {
        bestCount = c;
        best = h;
      }
    });
    if (best < 0) return null;
    const fmt = (h: number) => {
      const hh = h % 12 === 0 ? 12 : h % 12;
      return `${hh} ${h < 12 ? 'AM' : 'PM'}`;
    };
    return { from: fmt(best), to: fmt((best + 1) % 24), count: bestCount };
  }, [orders]);

  async function toggleAcceptingOrders() {
    if (!selectedRestaurant || togglingOrders) return;
    const prev = selectedRestaurant;
    const next = !(prev.accepting_orders !== 0);
    setTogglingOrders(true);
    setSelectedRestaurant({ ...prev, accepting_orders: next ? 1 : 0 });
    setRestaurants(list =>
      list.map(r => (r.id === prev.id ? { ...r, accepting_orders: next ? 1 : 0 } : r))
    );
    try {
      const res = await fetch(`/api/restaurants/${prev.slug}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accepting_orders: next }),
      });
      if (!res.ok) throw new Error('failed');
      showSuccess(
        next
          ? 'Ordering is live again.'
          : 'New orders are paused. Guests can still browse your menu.'
      );
    } catch {
      setSelectedRestaurant(prev);
      setRestaurants(list => list.map(r => (r.id === prev.id ? prev : r)));
      showError('Could not update ordering status.');
    } finally {
      setTogglingOrders(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-paper">
        <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
          <div className="skeleton h-14 w-44 rounded-full" />
          <div className="mt-8 grid gap-4 lg:grid-cols-[240px_1fr]">
            <div className="skeleton hidden h-[520px] rounded-[2rem] lg:block" />
            <div className="space-y-4">
              <div className="skeleton h-28 w-full rounded-[2rem]" />
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[0, 1, 2, 3].map(i => (
                  <div key={i} className="skeleton h-32 rounded-[1.6rem]" />
                ))}
              </div>
              <div className="skeleton h-64 w-full rounded-[2rem]" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const navItems = selectedRestaurant
    ? [
        { href: '/dashboard', label: 'Overview', icon: LayoutGrid, active: true, external: false },
        { href: `/dashboard/menu/${selectedRestaurant.slug}`, label: 'Menu editor', icon: UtensilsCrossed, active: false, external: false },
        { href: `/dashboard/orders/${selectedRestaurant.slug}`, label: 'Orders', icon: ClipboardList, active: false, external: false, badge: pending },
        { href: `/dashboard/qr/${selectedRestaurant.slug}`, label: 'QR codes', icon: QrCode, active: false, external: false },
        { href: `/dashboard/settings/${selectedRestaurant.slug}`, label: 'Settings', icon: Settings, active: false, external: false },
        { href: `/m/${selectedRestaurant.slug}`, label: 'Live menu', icon: ExternalLink, active: false, external: true },
      ]
    : [{ href: '/dashboard', label: 'Overview', icon: LayoutGrid, active: true, external: false }];

  return (
    <div className="relative min-h-screen overflow-x-clip bg-paper">
      {/* ambient */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="orb orb-lime left-[-12%] top-[-10%] h-[420px] w-[420px] opacity-50" />
        <div className="orb orb-violet right-[-16%] top-[20%] h-[460px] w-[460px] opacity-35" />
        <div className="orb orb-coral bottom-[-10%] left-[30%] h-[340px] w-[340px] opacity-25" />
      </div>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 bg-gradient-to-b from-paper via-paper/95 to-transparent px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] lg:hidden">
        <div className="glass-bar flex h-14 items-center justify-between rounded-full pl-4 pr-2">
          <Logo size="sm" href="/dashboard" />
          <div className="flex items-center gap-1.5">
            {user ? (
              <button
                onClick={handleSignOut}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-ink/10 bg-white/60 transition hover:bg-ink hover:text-paper active:scale-95"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : (
              <Link href="/login" className="inline-flex h-10 items-center rounded-full border border-ink/10 bg-white/50 px-3.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-ink/70 transition hover:bg-white hover:text-ink">
                Sign in
              </Link>
            )}
            <Link
              href="/dashboard/onboarding"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-ink text-lime transition active:scale-95"
              aria-label="Add a restaurant"
            >
              <Plus className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <div className="relative mx-auto flex max-w-[1400px] gap-6 px-3 py-4 sm:px-6 lg:px-6">
        {/* Desktop sidebar */}
        <aside className="sticky top-4 hidden h-[calc(100vh-2rem)] w-[248px] shrink-0 lg:block">
          <div className="glass-dark sheen flex h-full flex-col overflow-hidden rounded-[2rem] p-5">
            <div className="relative">
              <Logo href="/dashboard" className="[&_span]:!text-white" />
            </div>

            {/* Restaurant switcher */}
            {selectedRestaurant && (
              <div className="relative mt-7">
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/60">Your restaurant</p>
                <button
                  onClick={() => setSwitcherOpen(v => !v)}
                  className="mt-2 flex w-full items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] p-2.5 text-left transition hover:bg-white/[0.1]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[30%] bg-lime text-sm font-bold text-ink">
                    {selectedRestaurant.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold leading-tight">{selectedRestaurant.name}</span>
                    <span className="block truncate text-[10px] text-white/60">/{selectedRestaurant.slug}</span>
                  </span>
                  <ChevronDown className={`h-4 w-4 text-white/60 transition ${switcherOpen ? 'rotate-180' : ''}`} />
                </button>
                {switcherOpen && restaurants.length > 1 && (
                  <div className="glass absolute left-0 right-0 top-full z-20 mt-2 rounded-2xl p-1.5 text-ink animate-in">
                    {restaurants.map(r => (
                      <button
                        key={r.id}
                        onClick={() => {
                          setSelectedRestaurant(r);
                          setSwitcherOpen(false);
                        }}
                        className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-medium transition hover:bg-ink/5 ${
                          r.id === selectedRestaurant.id ? 'bg-ink text-lime' : ''
                        }`}
                      >
                        <Store className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{r.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Nav */}
            <nav className="relative mt-6 space-y-1">
              {navItems.map(item => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    target={item.external ? '_blank' : undefined}
                    className={`group flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[13px] font-medium transition ${
                      item.active
                        ? 'bg-lime text-ink shadow-[0_10px_24px_-12px_rgba(201,242,77,0.8)]'
                        : 'text-white/60 hover:bg-white/[0.07] hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="flex-1">{item.label}</span>
                    {item.badge ? (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-coral px-1 text-[10px] font-bold text-white">
                        {item.badge}
                      </span>
                    ) : item.external ? (
                      <ArrowUpRight className="h-3.5 w-3.5 opacity-40 transition group-hover:opacity-100" />
                    ) : null}
                  </Link>
                );
              })}
            </nav>

            <Link
              href="/dashboard/onboarding"
              className="relative mt-4 flex items-center justify-center gap-1.5 rounded-2xl border border-dashed border-white/15 px-3 py-2.5 text-[12px] font-medium text-white/60 transition hover:border-lime/60 hover:text-lime"
            >
              <Plus className="h-3.5 w-3.5" /> New restaurant
            </Link>

            <div className="relative mt-auto pt-6">
              <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-3.5">
                {user ? (
                  <>
                    <p className="truncate text-[13px] font-semibold">{user.name || user.email}</p>
                    <p className="mt-0.5 truncate text-[10px] text-white/60">{user.email}</p>
                    <button
                      onClick={handleSignOut}
                      className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-white/10 py-2 text-[11px] font-semibold text-white/80 transition hover:bg-white hover:text-ink"
                    >
                      <LogOut className="h-3 w-3" /> Sign out
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOutEverywhere}
                      className="mt-2 w-full text-center text-[10px] font-medium text-white/60 underline decoration-white/20 underline-offset-2 transition hover:text-white"
                    >
                      Sign out everywhere
                    </button>
                  </>
                ) : (
                  <>
                    <p className="flex items-center gap-1.5 text-[12px] font-semibold text-lime">
                      <span className="h-1.5 w-1.5 rounded-full bg-lime animate-pulse-dot" /> Guest mode
                    </p>
                    <p className="mt-1 text-[10.5px] leading-relaxed text-white/60">
                      No account needed. This browser remembers your menus.
                    </p>
                    <Link
                      href="/login"
                      className="mt-3 flex w-full items-center justify-center rounded-full bg-white/10 py-2 text-[11px] font-semibold text-white/80 transition hover:bg-lime hover:text-ink"
                    >
                      Sign in to sync
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </aside>

        {/* Main */}
        <main className="min-w-0 flex-1 pb-24">
          {error && (
            <div className="mb-5 flex items-center gap-2 rounded-2xl border border-coral/30 bg-coral-soft px-4 py-3 text-sm text-[#b13217]">
              {error}
            </div>
          )}

          {restaurants.length === 0 ? (
            /* ---------- EMPTY STATE ---------- */
            <div className="space-y-5">
              <div className="glass-dark sheen relative overflow-hidden rounded-[2.5rem] p-7 sm:p-12">
                <div className="absolute inset-0 bg-dots-light opacity-25" />
                <div
                  className="absolute -right-20 -top-20 h-80 w-80 rounded-full opacity-70 blur-2xl"
                  style={{ background: 'radial-gradient(circle, #c9f24d55, transparent 70%)' }}
                />
                <div className="relative max-w-2xl">
                  <span className="chip chip-lime chip-mono">
                    <Sparkles className="h-3 w-3" /> Welcome, chef
                  </span>
                  <h1 className="mt-5 text-[clamp(2.4rem,6vw,4rem)] font-bold leading-[0.95] tracking-[-0.045em] text-white">
                    Your first menu is
                    <br />
                    <span className="serif-italic font-normal text-lime">one name away.</span>
                  </h1>
                  <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/60">
                    No signup, no credit card, no 12-step wizard. Tell us what your restaurant is
                    called and start plating your menu.
                  </p>
                  <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                    <Link href="/dashboard/onboarding" className="btn-primary btn-lg justify-center">
                      Create my restaurant <ArrowUpRight className="h-4 w-4" />
                    </Link>
                    <Link href="/" className="btn-outline btn-lg justify-center border-white/20 bg-white/5 text-white hover:bg-lime hover:text-ink">
                      Back to site
                    </Link>
                  </div>
                  <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-white/60">
                    No account · No card · Free forever
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  { icon: UtensilsCrossed, title: 'Build your menu', body: 'Unlimited categories and dishes with prices, descriptions, and allergens.', accent: 'bg-lime text-ink' },
                  { icon: QrCode, title: 'Generate QR codes', body: 'Six modes — table, unified, hotel, kiosk, self-select, display-only.', accent: 'bg-violet text-white' },
                  { icon: ClipboardList, title: 'Take orders', body: 'Guests order from their phone. You accept, prepare, and complete.', accent: 'bg-coral text-white' },
                ].map((f, i) => (
                  <div key={f.title} className="card card-hover rounded-[1.8rem] p-6 animate-fade-in-up" style={{ animationDelay: `${i * 80}ms` }}>
                    <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${f.accent}`}>
                      <f.icon className="h-5 w-5" />
                    </span>
                    <h3 className="mt-4 text-lg font-bold tracking-tight">{f.title}</h3>
                    <p className="mt-1 text-[13px] leading-relaxed text-ink/60">{f.body}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            selectedRestaurant && (
              <div className="space-y-5">
                {/* Restaurant switcher on phones */}
                {restaurants.length > 1 && (
                  <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 py-0.5 lg:hidden">
                    {restaurants.map(r => (
                      <button
                        key={r.id}
                        onClick={() => setSelectedRestaurant(r)}
                        className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
                          r.id === selectedRestaurant.id
                            ? 'bg-lime text-ink ring-1 ring-ink/80'
                            : 'border border-ink/10 bg-white/60 text-ink/65'
                        }`}
                      >
                        <Store className="h-3.5 w-3.5" />
                        {r.name}
                      </button>
                    ))}
                  </div>
                )}

                {/* Greeting header */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="min-w-0">
                    <p className="eyebrow">
                      <span className="h-1.5 w-1.5 rounded-full bg-lime" />
                      {greeting()}, chef
                    </p>
                    <h1 className="mt-2 text-[clamp(1.9rem,4.5vw,2.8rem)] font-bold leading-[1.02] tracking-[-0.04em]">
                      {selectedRestaurant.name}
                      <span className="serif-italic font-normal text-ink/60"> dashboard.</span>
                    </h1>
                    <p className="mt-1.5 text-sm text-ink/60">
                      {selectedRestaurant.city ? `${selectedRestaurant.city} · ` : ''}
                      Here&apos;s what&apos;s cooking today.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={toggleAcceptingOrders}
                      disabled={togglingOrders}
                      className={`btn-sm inline-flex items-center gap-2 rounded-full border px-3.5 transition active:scale-95 disabled:opacity-60 ${
                        acceptingOrders
                          ? 'border-ink/10 bg-white/60 text-ink/70 hover:bg-white'
                          : 'border-coral/30 bg-coral-soft text-[#b13217]'
                      }`}
                      title={acceptingOrders ? 'Pause new orders' : 'Resume new orders'}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          acceptingOrders ? 'bg-lime animate-pulse-dot' : 'bg-coral'
                        }`}
                      />
                      {acceptingOrders ? 'Ordering on' : 'Ordering paused'}
                    </button>
                    <button
                      onClick={toggleSound}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/10 bg-white/60 text-ink/60 transition hover:bg-white hover:text-ink active:scale-95"
                      aria-label={soundOn ? 'Mute new order sound' : 'Unmute new order sound'}
                      title={soundOn ? 'New order sound on' : 'New order sound off'}
                    >
                      {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                    </button>
                    <Link href={`/dashboard/menu/${selectedRestaurant.slug}`} className="btn-outline btn-sm">
                      <UtensilsCrossed className="h-3.5 w-3.5" /> Edit menu
                    </Link>
                    <Link href={`/dashboard/qr/${selectedRestaurant.slug}`} className="btn-primary btn-sm">
                      <QrCode className="h-3.5 w-3.5" /> QR codes
                    </Link>
                  </div>
                </div>

                {/* Mobile nav chips */}
                <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 lg:hidden">
                  {navItems.map(item => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.label}
                        href={item.href}
                        target={item.external ? '_blank' : undefined}
                        className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-95 ${
                          item.active ? 'bg-ink text-lime' : 'border border-ink/10 bg-white/60 text-ink/65'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {item.label}
                        {item.badge ? (
                          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[9px] font-bold text-white">
                            {item.badge}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>

                {/* Stats bento */}
                <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4 lg:gap-4">
                  <div className="card card-hover rounded-[1.7rem] p-5">
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink/60">Total orders</p>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink/[0.06]">
                        <Receipt className="h-4 w-4" />
                      </span>
                    </div>
                    <p className="mt-3 text-[clamp(1.8rem,7.5vw,2.4rem)] font-bold leading-none tracking-[-0.04em] tabular-nums">{orders.length}</p>
                    <p className="mt-2 text-[11.5px] text-ink/60">All time</p>
                  </div>

                  <div className="card card-hover rounded-[1.7rem] p-5">
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink/60">Pending</p>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100">
                        <Clock className="h-4 w-4 text-amber-700" />
                      </span>
                    </div>
                    <p className="mt-3 text-[clamp(1.8rem,7.5vw,2.4rem)] font-bold leading-none tracking-[-0.04em] tabular-nums">{pending}</p>
                    <p className="mt-2 text-[11.5px] text-ink/60">{pending > 0 ? 'Waiting for you' : 'All caught up'}</p>
                  </div>

                  <div className="card card-hover rounded-[1.7rem] p-5">
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink/60">Completed</p>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-lime">
                        <CircleCheck className="h-4 w-4 text-ink" />
                      </span>
                    </div>
                    <p className="mt-3 text-[clamp(1.8rem,7.5vw,2.4rem)] font-bold leading-none tracking-[-0.04em] tabular-nums">{completedOrders.length}</p>
                    <p className="mt-2 text-[11.5px] text-ink/60">Orders served</p>
                  </div>

                  <div className="glass-dark sheen card-hover relative overflow-hidden rounded-[1.7rem] p-5">
                    <div className="absolute inset-0 bg-dots-light opacity-25" />
                    <div
                      className="absolute -right-8 -top-8 h-32 w-32 rounded-full opacity-70 blur-2xl"
                      style={{ background: 'radial-gradient(circle, #c9f24d55, transparent 70%)' }}
                    />
                    <div className="relative flex items-center justify-between">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/60">Revenue</p>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-lime text-ink">
                        <TrendingUp className="h-4 w-4" />
                      </span>
                    </div>
                    <p
                      className="relative mt-3 break-words text-[clamp(1.1rem,5vw,2.2rem)] font-bold leading-none tracking-[-0.04em] text-lime tabular-nums"
                      dir="ltr"
                    >
                      {money(revenue)}
                    </p>
                    <p className="relative mt-2 text-[11.5px] text-white/60">From completed orders</p>
                  </div>
                </div>

                {/* Quick actions bento */}
                <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12 lg:gap-4">
                  <Link
                    href={`/dashboard/menu/${selectedRestaurant.slug}`}
                    className="group relative col-span-1 overflow-hidden rounded-[2rem] bg-lime p-6 ring-1 ring-ink/90 transition duration-500 hover:-translate-y-1 hover:shadow-[0_30px_60px_-28px_rgba(160,205,30,0.9)] sm:p-7 lg:col-span-5"
                  >
                    <div className="absolute inset-0 bg-dots opacity-[0.15]" />
                    <div className="relative flex h-full flex-col justify-between gap-8">
                      <div className="flex items-start justify-between">
                        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ink text-lime">
                          <UtensilsCrossed className="h-5 w-5" />
                        </span>
                        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-ink/20 bg-white/30 transition duration-300 group-hover:bg-ink group-hover:text-lime">
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                      </div>
                      <div>
                        <h3 className="text-[1.7rem] font-bold leading-[1.02] tracking-[-0.035em]">
                          Menu <span className="serif-italic font-normal">editor.</span>
                        </h3>
                        <p className="mt-1.5 max-w-[260px] text-[13px] leading-relaxed text-ink/65">
                          Add dishes, set prices, flag allergens, and watch your menu come alive.
                        </p>
                      </div>
                    </div>
                  </Link>

                  <Link
                    href={`/dashboard/qr/${selectedRestaurant.slug}`}
                    className="glass-dark sheen group relative col-span-1 overflow-hidden rounded-[2rem] p-6 transition duration-500 hover:-translate-y-1 hover:shadow-2xl sm:p-7 lg:col-span-4"
                  >
                    <div className="absolute inset-0 bg-dots-light opacity-25" />
                    <div
                      className="absolute -bottom-16 -right-12 h-48 w-48 rounded-full opacity-70 blur-2xl transition duration-500 group-hover:scale-125"
                      style={{ background: 'radial-gradient(circle, #6c5cff66, transparent 70%)' }}
                    />
                    <div className="relative flex h-full flex-col justify-between gap-8">
                      <div className="flex items-start justify-between">
                        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-lime">
                          <QrCode className="h-5 w-5" />
                        </span>
                        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 transition duration-300 group-hover:bg-lime group-hover:text-ink">
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                      </div>
                      <div>
                        <h3 className="text-[1.7rem] font-bold leading-[1.02] tracking-[-0.035em] text-white">
                          QR <span className="serif-italic font-normal text-lime">codes.</span>
                        </h3>
                        <p className="mt-1.5 max-w-[240px] text-[13px] leading-relaxed text-white/60">
                          Six modes, instant download, print-ready. Put your menu on every table.
                        </p>
                      </div>
                    </div>
                  </Link>

                  <Link
                    href={`/m/${selectedRestaurant.slug}`}
                    target="_blank"
                    className="card card-hover group relative col-span-1 overflow-hidden rounded-[2rem] p-6 lg:col-span-3"
                  >
                    <div className="flex h-full flex-col justify-between gap-8">
                      <div className="flex items-start justify-between">
                        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ink text-lime">
                          <ExternalLink className="h-5 w-5" />
                        </span>
                        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-ink/10 bg-white/50 transition duration-300 group-hover:bg-ink group-hover:text-lime">
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                      </div>
                      <div>
                        <h3 className="text-[1.7rem] font-bold leading-[1.02] tracking-[-0.035em]">
                          Live <span className="serif-italic font-normal">menu.</span>
                        </h3>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-ink/60">
                          See exactly what your customers see.
                        </p>
                      </div>
                    </div>
                  </Link>
                </div>

                {/* Insights */}
                <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12 lg:gap-4">
                  <div className="card rounded-[2rem] p-5 sm:p-6 lg:col-span-7">
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
                          Last 7 days
                        </p>
                        <h2 className="mt-1 text-xl font-bold tracking-[-0.02em]">
                          <span className="serif-italic font-normal">Momentum.</span>
                        </h2>
                      </div>
                      <div className="text-end">
                        <p className="text-xl font-bold tracking-tight tabular-nums" dir="ltr">
                          {money(weekRevenue)}
                        </p>
                        <p className="text-[11px] text-ink/60">
                          {weekOrders} order{weekOrders === 1 ? '' : 's'} this week
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex h-24 items-end gap-2">
                      {dayBuckets.map((d, i) => {
                        const h =
                          d.total > 0 ? Math.max(10, Math.round((d.total / maxDay) * 100)) : 4;
                        const isToday = i === dayBuckets.length - 1;
                        return (
                          <div
                            key={d.key}
                            className="flex h-full flex-1 items-end"
                            title={`${d.label}: ${money(d.total)} · ${d.count} order${d.count === 1 ? '' : 's'}`}
                          >
                            <div
                              className={`w-full rounded-t-[10px] transition-all duration-500 ${
                                d.total > 0
                                  ? isToday
                                    ? 'bg-lime ring-1 ring-ink/80'
                                    : 'bg-ink/80'
                                  : 'bg-ink/[0.08]'
                              }`}
                              style={{ height: `${h}%` }}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-1.5 flex gap-2">
                      {dayBuckets.map((d, i) => (
                        <span
                          key={d.key}
                          className={`flex-1 text-center font-mono text-[9.5px] uppercase tracking-[0.08em] ${
                            i === dayBuckets.length - 1 ? 'font-bold text-ink' : 'text-ink/60'
                          }`}
                        >
                          {d.label}
                        </span>
                      ))}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-ink/[0.06] pt-3 text-[11.5px] text-ink/60">
                      <span>
                        <span className="font-semibold text-ink/75" dir="ltr">
                          {money(avgOrder)}
                        </span>{' '}
                        avg order
                      </span>
                      {peakHour && (
                        <span>
                          Busiest hour{' '}
                          <span className="font-semibold text-ink/75">
                            {peakHour.from}–{peakHour.to}
                          </span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-lime ring-1 ring-ink/60" /> Today
                      </span>
                    </div>
                  </div>

                  <div className="card rounded-[2rem] p-5 sm:p-6 lg:col-span-5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
                      Most ordered
                    </p>
                    <h2 className="mt-1 text-xl font-bold tracking-[-0.02em]">
                      Top <span className="serif-italic font-normal">dishes.</span>
                    </h2>
                    {topDishes.length === 0 ? (
                      <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink/10 px-4 py-8 text-center">
                        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-ink text-lime">
                          <Sparkles className="h-5 w-5" />
                        </span>
                        <p className="mt-3 text-sm font-semibold">Your bestsellers will show up here.</p>
                        <p className="mt-1 text-[12px] text-ink/60">
                          As soon as orders start coming in.
                        </p>
                      </div>
                    ) : (
                      <ul className="mt-4 space-y-1">
                        {topDishes.map((dish, i) => (
                          <li key={`${dish.name}-${i}`} className="flex items-center gap-3 rounded-2xl px-1.5 py-2">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink/[0.06] font-mono text-[11px] font-semibold text-ink/60">
                              {i + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13.5px] font-semibold leading-tight">
                                {dish.name}
                              </p>
                              <p className="mt-0.5 text-[11px] text-ink/60" dir="ltr">
                                {dish.qty} sold · {money(dish.revenue)}
                              </p>
                            </div>
                            <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-ink/[0.07] sm:block">
                              <div
                                className="h-full rounded-full bg-lime"
                                style={{
                                  width: `${Math.max(12, Math.round((dish.qty / topDishes[0].qty) * 100))}%`,
                                }}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Recent orders */}
                <div className="card overflow-hidden rounded-[2rem]">
                  <div className="flex items-center justify-between gap-2 px-4 py-4 sm:px-6 sm:py-5">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">Kitchen feed</p>
                      <h2 className="mt-1 text-xl font-bold tracking-[-0.02em]">Recent orders</h2>
                    </div>
                    <Link
                      href={`/dashboard/orders/${selectedRestaurant.slug}`}
                      className="btn-outline btn-sm shrink-0"
                    >
                      View all <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {orders.length === 0 ? (
                    <div className="border-t border-ink/[0.06] px-5 py-12 text-center sm:px-6 sm:py-14">
                      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-[30%] bg-ink text-lime">
                        <Bell className="h-6 w-6" />
                      </span>
                      <p className="mt-4 font-bold">No orders yet — for now.</p>
                      <p className="mx-auto mt-1 max-w-xs text-sm text-ink/60">
                        Share your QR code or live menu link and the first ticket will land right here.
                      </p>
                      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                        <Link href={`/dashboard/qr/${selectedRestaurant.slug}`} className="btn-primary btn-sm">
                          Get my QR code
                        </Link>
                        <Link href={`/m/${selectedRestaurant.slug}`} target="_blank" className="btn-outline btn-sm">
                          Preview menu
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <ul className="border-t border-ink/[0.06]">
                      {orders.slice(0, 6).map(o => (
                        <li
                          key={o.id}
                          className="flex items-center gap-3 border-b border-ink/[0.05] px-4 py-3.5 transition last:border-0 hover:bg-white/40 sm:px-6 sm:py-4"
                        >
                          <span className="flex h-10 min-w-[46px] shrink-0 items-center justify-center rounded-2xl bg-ink/[0.05] px-2 font-mono text-[11px] font-semibold">
                            #{o.order_number}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 items-center gap-x-2">
                              <p className="truncate text-sm font-semibold">{o.customer_name || 'Guest order'}</p>
                              <span className="hidden shrink-0 rounded-full bg-ink/[0.05] px-2 py-0.5 text-[10px] font-medium capitalize text-ink/60 sm:inline">
                                {o.order_type?.replace('_', ' ')}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11.5px] text-ink/60">
                              {timeAgo(o.created_at)}
                              <span className="capitalize sm:hidden"> · {o.order_type?.replace('_', ' ')}</span>
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5">
                            <span
                              className="text-sm font-bold tracking-tight tabular-nums"
                              dir="ltr"
                            >
                              {money(o.total_amount || 0)}
                            </span>
                            <span className={`chip !px-2 !py-0.5 !text-[10px] ${STATUS_STYLE[o.status] || 'bg-ink/5 text-ink/60'}`}>
                              {o.status}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Footer note */}
                <div className="flex flex-col items-start justify-between gap-2 px-1 pt-2 text-[11px] text-ink/60 sm:flex-row sm:items-center">
                  <span className="font-mono uppercase tracking-[0.14em]">Free forever · No forced signup</span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Guest data lives in this browser
                  </span>
                </div>
              </div>
            )
          )}
        </main>
      </div>
    </div>
  );
}
