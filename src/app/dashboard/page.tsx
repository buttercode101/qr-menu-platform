'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Logo, { LogoMark } from '@/components/Logo';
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
} from 'lucide-react';

interface Restaurant {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  city: string | null;
  phone: string | null;
}

interface Order {
  id: string;
  order_number: string;
  status: string;
  total_amount: number;
  order_type: string;
  customer_name?: string | null;
  created_at: string;
}

const STATUS_STYLE: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  PREPARING: 'bg-violet-soft text-[#4a3bd6]',
  COMPLETED: 'bg-lime text-ink',
  CANCELLED: 'bg-coral-soft text-[#c53c1f]',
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

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);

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

  useEffect(() => {
    async function loadOrders() {
      if (!selectedRestaurant) return;
      try {
        const res = await fetch(`/api/orders/${selectedRestaurant.slug}`);
        const data = await res.json();
        setOrders(data.orders || []);
      } catch (err) {
        console.error(err);
      }
    }
    loadOrders();
  }, [selectedRestaurant]);

  async function handleSignOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
  }

  const pending = orders.filter(o => o.status === 'PENDING').length;
  const completedOrders = orders.filter(o => o.status === 'COMPLETED');
  const revenue = completedOrders.reduce((s, o) => s + (o.total_amount || 0), 0);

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
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/35">Your restaurant</p>
                <button
                  onClick={() => setSwitcherOpen(v => !v)}
                  className="mt-2 flex w-full items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] p-2.5 text-left transition hover:bg-white/[0.1]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[30%] bg-lime text-sm font-bold text-ink">
                    {selectedRestaurant.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold leading-tight">{selectedRestaurant.name}</span>
                    <span className="block truncate text-[10px] text-white/40">/{selectedRestaurant.slug}</span>
                  </span>
                  <ChevronDown className={`h-4 w-4 text-white/40 transition ${switcherOpen ? 'rotate-180' : ''}`} />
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
              className="relative mt-4 flex items-center justify-center gap-1.5 rounded-2xl border border-dashed border-white/15 px-3 py-2.5 text-[12px] font-medium text-white/50 transition hover:border-lime/60 hover:text-lime"
            >
              <Plus className="h-3.5 w-3.5" /> New restaurant
            </Link>

            <div className="relative mt-auto pt-6">
              <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-3.5">
                {user ? (
                  <>
                    <p className="truncate text-[13px] font-semibold">{user.name || user.email}</p>
                    <p className="mt-0.5 truncate text-[10px] text-white/40">{user.email}</p>
                    <button
                      onClick={handleSignOut}
                      className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-white/10 py-2 text-[11px] font-semibold text-white/80 transition hover:bg-white hover:text-ink"
                    >
                      <LogOut className="h-3 w-3" /> Sign out
                    </button>
                  </>
                ) : (
                  <>
                    <p className="flex items-center gap-1.5 text-[12px] font-semibold text-lime">
                      <span className="h-1.5 w-1.5 rounded-full bg-lime animate-pulse-dot" /> Guest mode
                    </p>
                    <p className="mt-1 text-[10.5px] leading-relaxed text-white/40">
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
            <div className="mb-5 flex items-center gap-2 rounded-2xl border border-coral/30 bg-coral-soft px-4 py-3 text-sm text-[#c53c1f]">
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
                  <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/55">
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
                  <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-white/35">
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
                    <p className="mt-1 text-[13px] leading-relaxed text-ink/55">{f.body}</p>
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
                      <span className="serif-italic font-normal text-ink/40"> dashboard.</span>
                    </h1>
                    <p className="mt-1.5 text-sm text-ink/50">
                      {selectedRestaurant.city ? `${selectedRestaurant.city} · ` : ''}
                      Here&apos;s what&apos;s cooking today.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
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
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink/45">Total orders</p>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink/[0.06]">
                        <Receipt className="h-4 w-4" />
                      </span>
                    </div>
                    <p className="mt-3 text-[clamp(1.8rem,7.5vw,2.4rem)] font-bold leading-none tracking-[-0.04em] tabular-nums">{orders.length}</p>
                    <p className="mt-2 text-[11.5px] text-ink/45">All time</p>
                  </div>

                  <div className="card card-hover rounded-[1.7rem] p-5">
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink/45">Pending</p>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100">
                        <Clock className="h-4 w-4 text-amber-700" />
                      </span>
                    </div>
                    <p className="mt-3 text-[clamp(1.8rem,7.5vw,2.4rem)] font-bold leading-none tracking-[-0.04em] tabular-nums">{pending}</p>
                    <p className="mt-2 text-[11.5px] text-ink/45">{pending > 0 ? 'Waiting for you' : 'All caught up'}</p>
                  </div>

                  <div className="card card-hover rounded-[1.7rem] p-5">
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink/45">Completed</p>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-lime">
                        <CircleCheck className="h-4 w-4 text-ink" />
                      </span>
                    </div>
                    <p className="mt-3 text-[clamp(1.8rem,7.5vw,2.4rem)] font-bold leading-none tracking-[-0.04em] tabular-nums">{completedOrders.length}</p>
                    <p className="mt-2 text-[11.5px] text-ink/45">Orders served</p>
                  </div>

                  <div className="glass-dark sheen card-hover relative overflow-hidden rounded-[1.7rem] p-5">
                    <div className="absolute inset-0 bg-dots-light opacity-25" />
                    <div
                      className="absolute -right-8 -top-8 h-32 w-32 rounded-full opacity-70 blur-2xl"
                      style={{ background: 'radial-gradient(circle, #c9f24d55, transparent 70%)' }}
                    />
                    <div className="relative flex items-center justify-between">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/45">Revenue</p>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-lime text-ink">
                        <TrendingUp className="h-4 w-4" />
                      </span>
                    </div>
                    <p className="relative mt-3 break-words text-[clamp(1.1rem,5vw,2.2rem)] font-bold leading-none tracking-[-0.04em] text-lime tabular-nums">
                      ${revenue.toFixed(2)}
                    </p>
                    <p className="relative mt-2 text-[11.5px] text-white/40">From completed orders</p>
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
                        <p className="mt-1.5 max-w-[240px] text-[13px] leading-relaxed text-white/50">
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
                        <p className="mt-1.5 text-[13px] leading-relaxed text-ink/55">
                          See exactly what your customers see.
                        </p>
                      </div>
                    </div>
                  </Link>
                </div>

                {/* Recent orders */}
                <div className="card overflow-hidden rounded-[2rem]">
                  <div className="flex items-center justify-between gap-2 px-4 py-4 sm:px-6 sm:py-5">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/40">Kitchen feed</p>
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
                      <p className="mx-auto mt-1 max-w-xs text-sm text-ink/50">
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
                              <span className="hidden shrink-0 rounded-full bg-ink/[0.05] px-2 py-0.5 text-[10px] font-medium capitalize text-ink/50 sm:inline">
                                {o.order_type?.replace('_', ' ')}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11.5px] text-ink/45">
                              {timeAgo(o.created_at)}
                              <span className="capitalize sm:hidden"> · {o.order_type?.replace('_', ' ')}</span>
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5">
                            <span className="text-sm font-bold tracking-tight tabular-nums">
                              ${(o.total_amount || 0).toFixed(2)}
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
                <div className="flex flex-col items-start justify-between gap-2 px-1 pt-2 text-[11px] text-ink/35 sm:flex-row sm:items-center">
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
