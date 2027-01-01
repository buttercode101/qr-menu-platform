'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'next/navigation';
import AppHeader from '@/components/AppHeader';
import { showSuccess, showError } from '@/lib/toast';
import { formatMoney } from '@/lib/format';
import { playOrderChime, unlockAudio } from '@/lib/sound';
import {
  ClipboardList,
  Clock,
  CircleCheck,
  CircleAlert,
  TrendingUp,
  Receipt,
  ArrowRight,
  X,
  ChefHat,
  UtensilsCrossed,
  ShoppingBag,
  Bike,
  BellRing,
  ReceiptText,
  Printer,
  Check,
  type LucideIcon,
} from 'lucide-react';

interface Order {
  id: string;
  order_number: string;
  status: string;
  total_amount: number;
  order_type: string;
  created_at: string;
  customer_name: string | null;
  item_count?: number;
  table_number?: string | null;
  room_number?: string | null;
  notes?: string | null;
  items?: { item_id: string; name: string; quantity: number; unit_price: number; notes?: string | null }[];
}

interface ServiceRequest {
  id: string;
  type: 'waiter' | 'bill' | string;
  table_number: string | null;
  note?: string | null;
  status: string;
  created_at: string;
  resolved_at?: string | null;
}

const FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'PENDING', label: 'Pending' },
  { id: 'PREPARING', label: 'Preparing' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
] as const;

const STATUS_STYLE: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  PREPARING: 'bg-violet-soft text-[#4a3bd6]',
  COMPLETED: 'bg-lime text-ink',
  CANCELLED: 'bg-coral-soft text-[#b13217]',
};

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Pending',
  PREPARING: 'Preparing',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const TYPE_META: Record<string, { icon: LucideIcon; label: string }> = {
  dine_in: { icon: UtensilsCrossed, label: 'Dine in' },
  pickup: { icon: ShoppingBag, label: 'Pickup' },
  delivery: { icon: Bike, label: 'Delivery' },
};

function formatTime(value: string) {
  if (!value) return '';
  const d = new Date(value.includes('T') ? value : value.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return value;
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function OrdersPage() {
  const params = useParams();
  const slug = params.slug as string;

  const [restaurantName, setRestaurantName] = useState('');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('ALL');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [currency, setCurrency] = useState('USD');
  const knownIds = useRef<Set<string> | null>(null);
  const knownRequestIds = useRef<Set<string> | null>(null);
  const soundRef = useRef(true);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [updatingRequest, setUpdatingRequest] = useState<string | null>(null);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);

  const loadOrders = useCallback(async (silent = false) => {
    try {
      const ordersRes = await fetch(`/api/orders/${slug}`);
      const ordersData = await ordersRes.json();
      if (!ordersRes.ok) throw new Error(ordersData.error || 'Failed to load orders');
      const next: Order[] = ordersData.orders || [];
      const nextRequests: ServiceRequest[] = Array.isArray(ordersData.requests) ? ordersData.requests : [];
      let chimed = false;
      if (knownIds.current) {
        const fresh = next.filter(o => !knownIds.current!.has(o.id) && o.status === 'PENDING');
        if (fresh.length > 0) {
          if (soundRef.current) {
            playOrderChime();
            chimed = true;
          }
          showSuccess(
            fresh.length === 1
              ? `New order #${fresh[0].order_number} just landed.`
              : `${fresh.length} new orders just landed.`,
            5000
          );
        }
      }
      const openReqs = nextRequests.filter(r => r.status === 'OPEN');
      if (knownRequestIds.current) {
        const freshReqs = openReqs.filter(r => !knownRequestIds.current!.has(r.id));
        if (freshReqs.length > 0) {
          if (soundRef.current && !chimed) playOrderChime();
          const r = freshReqs[0];
          showSuccess(
            freshReqs.length === 1
              ? `${r.table_number ? `Table ${r.table_number}` : 'A table'} ${
                  r.type === 'bill' ? 'asked for the bill.' : 'is calling a waiter.'
                }`
              : `${freshReqs.length} new service requests.`,
            5000
          );
        }
      }
      knownIds.current = new Set(next.map(o => o.id));
      knownRequestIds.current = new Set(openReqs.map(r => r.id));
      setOrders(next);
      setRequests(nextRequests);
      setLastSync(new Date());
    } catch (err) {
      if (!silent) setError((err as unknown as Error).message || 'Failed to load orders');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    knownIds.current = null; // eslint-disable-next-line react-hooks/set-state-in-effect
    loadOrders();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') loadOrders(true);
    }, 8000);
    return () => clearInterval(t);
  }, [loadOrders]);

  useEffect(() => {
    try {
      soundRef.current = localStorage.getItem('qr_order_sound') !== '0';
    } catch {
      // ignore
    }
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    const onSound = (e: Event) => {
      soundRef.current = (e as CustomEvent).detail !== false;
    };
    window.addEventListener('qr-order-sound', onSound);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('qr-order-sound', onSound);
    };
  }, []);

  useEffect(() => {
    fetch(`/api/restaurants/${slug}`)
      .then(r => r.json())
      .then(d => {
        if (d.restaurant?.name) setRestaurantName(d.restaurant.name);
        if (d.restaurant?.currency) setCurrency(d.restaurant.currency);
      })
      .catch(() => {});
  }, [slug]);

  async function updateStatus(order: Order, status: string) {
    if (status === 'CANCELLED' && !confirm(`Cancel order #${order.order_number}? The guest won't be notified automatically.`)) {
      return;
    }
    setUpdatingId(order.id);
    try {
      const res = await fetch(`/api/orders/${slug}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: order.id, status }),
      });
      if (res.ok) {
        setOrders(prev => prev.map(o => (o.id === order.id ? { ...o, status } : o)));
        if (status === 'PREPARING') showSuccess(`Order #${order.order_number} accepted — into the kitchen!`);
        else if (status === 'COMPLETED') showSuccess(`Order #${order.order_number} complete. Order up!`);
        else if (status === 'CANCELLED') showSuccess(`Order #${order.order_number} cancelled.`);
      } else {
        showError('Could not update the order. Try again.');
      }
    } catch {
      showError('Network error — order not updated.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function resolveRequest(req: ServiceRequest) {
    setUpdatingRequest(req.id);
    try {
      const res = await fetch(`/api/orders/${slug}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request_id: req.id }),
      });
      if (res.ok) {
        setRequests(prev =>
          prev.map(r =>
            r.id === req.id
              ? { ...r, status: 'RESOLVED', resolved_at: new Date().toISOString() }
              : r
          )
        );
        showSuccess(req.type === 'bill' ? 'Bill delivered — request closed.' : 'Waiter sent — request closed.');
      } else {
        showError('Could not update the request. Try again.');
      }
    } catch {
      showError('Network error — request not updated.');
    } finally {
      setUpdatingRequest(null);
    }
  }

  // Trigger the browser print dialog for the selected kitchen ticket.
  useEffect(() => {
    if (!printOrder) return;
    const clear = () => setPrintOrder(null);
    const timer = window.setTimeout(() => {
      try {
        window.print();
      } catch {
        clear();
      }
    }, 140);
    window.addEventListener('afterprint', clear);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', clear);
    };
  }, [printOrder]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: orders.length };
    for (const f of FILTERS) if (f.id !== 'ALL') c[f.id] = 0;
    for (const o of orders) c[o.status] = (c[o.status] || 0) + 1;
    return c;
  }, [orders]);

  const openRequests = useMemo(() => requests.filter(r => r.status === 'OPEN'), [requests]);
  const filtered = filter === 'ALL' ? orders : orders.filter(o => o.status === filter);
  const pending = counts.PENDING || 0;
  const preparing = counts.PREPARING || 0;
  const completed = counts.COMPLETED || 0;
  const revenue = orders.filter(o => o.status === 'COMPLETED').reduce((s, o) => s + (o.total_amount || 0), 0);

  if (loading) {
    return (
      <div className="min-h-screen bg-paper">
        <div className="wrap py-8">
          <div className="skeleton h-12 w-52 rounded-full" />
          <div className="mt-6 grid gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="skeleton h-28 rounded-[1.6rem]" />
            ))}
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map(i => (
              <div key={i} className="skeleton h-56 rounded-[1.8rem]" />
            ))}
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
          <a href={`/dashboard/orders/${slug}`} className="btn-dark btn-sm mt-5 inline-flex">
            Try again
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-x-clip bg-paper">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="orb orb-coral right-[-10%] top-[-6%] h-[380px] w-[380px] opacity-30" />
        <div className="orb orb-lime left-[-12%] top-[30%] h-[420px] w-[420px] opacity-35" />
      </div>

      <AppHeader slug={slug} title="Orders" eyebrow={restaurantName || slug} />

      <div className="wrap relative py-6 sm:py-8">
        {/* Heading */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-lime animate-pulse-dot" />
              Live kitchen feed {lastSync ? `· synced ${formatTime(lastSync.toISOString())}` : ''}
            </p>
            <h1 className="mt-2 text-[clamp(2.2rem,5vw,3.4rem)] font-bold leading-none tracking-[-0.045em]">
              Order <span className="serif-italic font-normal">up.</span>
            </h1>
            <p className="mt-2 text-sm text-ink/60">
              New tickets land here automatically. Accept, cook, complete — done.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {pending > 0 ? (
              <a href="#orders" className="btn-primary btn-sm">
                <Clock className="h-3.5 w-3.5" /> {pending} waiting
              </a>
            ) : (
              <span className="chip chip-glass chip-mono">
                <CircleCheck className="h-3 w-3" /> All caught up
              </span>
            )}
          </div>
        </div>

        {/* Table-side service requests */}
        {openRequests.length > 0 && (
          <section className="mb-6 animate-fade-in-up">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="flex items-center gap-2 text-[15px] font-bold tracking-[-0.01em]">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-coral opacity-70" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-coral" />
                </span>
                Table service
              </h2>
              <span className="chip chip-coral chip-mono">
                {openRequests.length} open
              </span>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {openRequests.map(req => {
                const isBill = req.type === 'bill';
                const ReqIcon = isBill ? ReceiptText : BellRing;
                const busy = updatingRequest === req.id;
                return (
                  <li
                    key={req.id}
                    className="glass-dark sheen relative overflow-hidden rounded-[1.6rem] p-4"
                  >
                    <div className="relative flex items-center gap-3">
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[1.1rem] ${
                          isBill ? 'bg-coral text-white' : 'bg-lime text-ink'
                        }`}
                      >
                        <ReqIcon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-bold leading-tight tracking-[-0.01em] text-white">
                          {req.table_number
                            ? `Table ${req.table_number}`
                            : isBill
                              ? 'Bill requested'
                              : 'Waiter requested'}
                        </p>
                        <p className="mt-0.5 truncate text-[11.5px] text-white/60">
                          {isBill ? 'Guest asked for the bill' : 'Guest is calling a waiter'} ·{' '}
                          {formatTime(req.created_at)}
                        </p>
                      </div>
                      <button
                        onClick={() => resolveRequest(req)}
                        disabled={busy}
                        className="btn-primary btn-sm shrink-0 disabled:opacity-60"
                      >
                        <Check className="h-3.5 w-3.5" /> {busy ? '…' : 'Done'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Stats */}
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="card rounded-[1.6rem] p-4 sm:p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink/60">Waiting</p>
            <p className="mt-2 text-[clamp(1.6rem,7vw,2rem)] font-bold leading-none tracking-[-0.04em] tabular-nums">{pending}</p>
            <p className="mt-1.5 flex items-center gap-1 text-[11px] text-ink/60">
              <Clock className="h-3 w-3" /> Needs accepting
            </p>
          </div>
          <div className="card rounded-[1.6rem] p-4 sm:p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink/60">In the kitchen</p>
            <p className="mt-2 text-[clamp(1.6rem,7vw,2rem)] font-bold leading-none tracking-[-0.04em] tabular-nums">{preparing}</p>
            <p className="mt-1.5 flex items-center gap-1 text-[11px] text-ink/60">
              <ChefHat className="h-3 w-3" /> Being prepared
            </p>
          </div>
          <div className="card rounded-[1.6rem] p-4 sm:p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink/60">Served</p>
            <p className="mt-2 text-[clamp(1.6rem,7vw,2rem)] font-bold leading-none tracking-[-0.04em] tabular-nums">{completed}</p>
            <p className="mt-1.5 flex items-center gap-1 text-[11px] text-ink/60">
              <CircleCheck className="h-3 w-3" /> Completed orders
            </p>
          </div>
          <div className="glass-dark sheen relative overflow-hidden rounded-[1.6rem] p-4 sm:p-5">
            <div className="absolute inset-0 bg-dots-light opacity-25" />
            <div
              className="absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-70 blur-2xl"
              style={{ background: 'radial-gradient(circle, #c9f24d55, transparent 70%)' }}
            />
            <p className="relative font-mono text-[10px] uppercase tracking-[0.14em] text-white/60">Revenue</p>
            <p
              className="relative mt-2 break-words text-[clamp(1.15rem,5.2vw,1.9rem)] font-bold leading-none tracking-[-0.04em] text-lime tabular-nums"
              dir="ltr"
            >
              {formatMoney(revenue, currency)}
            </p>
            <p className="relative mt-1.5 flex items-center gap-1 text-[11px] text-white/60">
              <TrendingUp className="h-3 w-3" /> From completed orders
            </p>
          </div>
        </div>

        {/* Filters */}
        <div id="orders" className="no-scrollbar -mx-5 mb-5 flex scroll-mt-24 gap-2 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          {FILTERS.map(f => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-95 ${
                  active
                    ? 'bg-ink text-lime shadow-[0_10px_24px_-12px_rgba(11,11,12,0.8)]'
                    : 'border border-ink/10 bg-white/60 text-ink/60 hover:bg-white'
                }`}
              >
                {f.label}
                <span
                  className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                    active ? 'bg-lime text-ink' : 'bg-ink/[0.06] text-ink/60'
                  }`}
                >
                  {counts[f.id] || 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* Orders */}
        {filtered.length === 0 ? (
          <div className="card flex flex-col items-center rounded-[2rem] px-6 py-16 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-[30%] bg-ink text-lime">
              <ClipboardList className="h-7 w-7" />
            </span>
            <p className="mt-4 text-xl font-bold tracking-tight">
              {filter === 'ALL' ? 'No orders yet.' : `No ${STATUS_LABEL[filter]?.toLowerCase()} orders.`}
            </p>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-ink/60">
              {filter === 'ALL'
                ? 'Share your QR code or live menu link — the first ticket will pop up right here.'
                : 'Try another filter or check back in a moment.'}
            </p>
            {filter === 'ALL' && (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <a href={`/dashboard/qr/${slug}`} className="btn-primary btn-sm">
                  Get my QR code <ArrowRight className="h-3.5 w-3.5" />
                </a>
                <a href={`/m/${slug}`} target="_blank" className="btn-outline btn-sm">
                  Preview menu
                </a>
              </div>
            )}
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((order, idx) => {
              const type = TYPE_META[order.order_type] || { icon: Receipt, label: order.order_type?.replace('_', ' ') || 'Order' };
              const TypeIcon = type.icon;
              const busy = updatingId === order.id;
              return (
                <li
                  key={order.id}
                  className="card card-hover flex flex-col rounded-[1.9rem] p-5 animate-fade-in-up"
                  style={{ animationDelay: `${Math.min(idx * 45, 270)}ms` }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-11 min-w-[52px] shrink-0 items-center justify-center rounded-[1.1rem] bg-ink px-2 font-mono text-[11.5px] font-semibold text-lime">
                        #{order.order_number}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-bold leading-tight tracking-[-0.01em]">
                          {order.customer_name || 'Guest'}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-1 text-[11.5px] text-ink/60">
                          <TypeIcon className="h-3 w-3 shrink-0" />
                          <span>
                            {type.label}
                            {order.table_number ? ` · Table ${order.table_number}` : ''}
                            {order.room_number ? ` · Room ${order.room_number}` : ''}
                          </span>
                        </p>
                      </div>
                    </div>
                    <span className={`chip shrink-0 ${STATUS_STYLE[order.status] || 'bg-ink/5 text-ink/60'}`}>
                      {STATUS_LABEL[order.status] || order.status}
                    </span>
                  </div>

                  <div className="mt-4 flex items-end justify-between gap-3 rounded-[1.3rem] bg-ink/[0.035] px-4 py-3">
                    <div>
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink/60">Total</p>
                      <p className="mt-0.5 text-2xl font-bold leading-none tracking-[-0.03em]" dir="ltr">
                        {formatMoney(order.total_amount || 0, currency)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink/60">Placed</p>
                      <p className="mt-0.5 text-[12.5px] font-medium text-ink/60">{formatTime(order.created_at)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink/60">Items</p>
                      <p className="mt-0.5 text-[12.5px] font-medium text-ink/60">{order.item_count ?? '—'}</p>
                    </div>
                  </div>

                  {order.items && order.items.length > 0 && (
                    <ul className="mt-3 space-y-1.5 border-t border-ink/[0.06] pt-3">
                      {order.items.map((line, i) => (
                        <li key={`${line.item_id}-${i}`} className="flex items-start justify-between gap-3 text-[12.5px] leading-snug">
                          <span className="flex min-w-0 items-start gap-2 text-ink/75">
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-ink">{line.quantity}×</span>
                            <span className="min-w-0 break-words">
                              {line.name}
                              {line.notes ? (
                                <span className="mt-0.5 block text-[11px] italic text-ink/60">
                                  “{line.notes}”
                                </span>
                              ) : null}
                            </span>
                          </span>
                          <span className="shrink-0 font-medium tabular-nums text-ink/60" dir="ltr">
                            {formatMoney(line.unit_price * line.quantity, currency)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {order.notes && (
                    <p className="mt-2.5 line-clamp-2 rounded-2xl border border-dashed border-ink/10 px-3 py-2 text-[11.5px] leading-snug text-ink/60">
                      {order.notes}
                    </p>
                  )}

                  <div className="mt-auto flex items-center gap-2 pt-4">
                    {order.status === 'PENDING' && (
                      <>
                        <button
                          onClick={() => updateStatus(order, 'PREPARING')}
                          disabled={busy}
                          className="btn-primary btn-sm flex-1 disabled:opacity-50"
                        >
                          <ChefHat className="h-3.5 w-3.5" /> {busy ? 'Working…' : 'Accept order'}
                        </button>
                        <button
                          onClick={() => updateStatus(order, 'CANCELLED')}
                          disabled={busy}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink/10 bg-white/60 text-ink/60 transition hover:bg-coral hover:text-white active:scale-95 disabled:opacity-50"
                          aria-label={`Cancel order ${order.order_number}`}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </>
                    )}
                    {order.status === 'PREPARING' && (
                      <button
                        onClick={() => updateStatus(order, 'COMPLETED')}
                        disabled={busy}
                        className="btn-primary btn-sm flex-1 disabled:opacity-50"
                      >
                        <CircleCheck className="h-3.5 w-3.5" /> {busy ? 'Working…' : 'Mark as served'}
                      </button>
                    )}
                    {(order.status === 'COMPLETED' || order.status === 'CANCELLED') && (
                      <span className="flex flex-1 items-center gap-1.5 py-2 text-[11.5px] text-ink/60">
                        <Receipt className="h-3.5 w-3.5" />
                        {order.status === 'COMPLETED' ? 'Served — nice work.' : 'Cancelled.'}
                      </span>
                    )}
                    <button
                      onClick={() => setPrintOrder(order)}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink/10 bg-white/60 text-ink/60 transition hover:bg-ink hover:text-paper active:scale-95"
                      aria-label={`Print kitchen ticket #${order.order_number}`}
                      title="Print kitchen ticket"
                    >
                      <Printer className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Hidden until printed: a crisp 80mm kitchen ticket for the pass.
          Portaled to <body> so print CSS can hide the entire app cleanly. */}
      {printOrder && typeof document !== 'undefined' && createPortal((() => {
        const meta = TYPE_META[printOrder.order_type] || {
          icon: Receipt,
          label: printOrder.order_type || 'Order',
        };
        const placed = new Date(
          printOrder.created_at.includes('T')
            ? printOrder.created_at
            : printOrder.created_at.replace(' ', 'T') + 'Z'
        );
        return (
          <div id="kitchen-ticket" className="kitchen-ticket" aria-hidden="true">
            <div style={{ maxWidth: 340, margin: '0 auto', fontFamily: 'var(--font-mono), monospace', color: '#000' }}>
              <div style={{ textAlign: 'center', borderBottom: '2px dashed #000', paddingBottom: 10 }}>
                <div style={{ fontSize: 10, letterSpacing: '0.2em', textTransform: 'uppercase' }}>
                  Kitchen ticket
                </div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}>
                  {restaurantName || slug}
                </div>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  padding: '10px 0',
                  borderBottom: '1px solid #000',
                }}
              >
                <div>
                  <div style={{ fontSize: 24, fontWeight: 700, lineHeight: 1 }}>
                    #{printOrder.order_number}
                  </div>
                  <div style={{ fontSize: 12, marginTop: 3 }}>
                    {meta.label}
                    {printOrder.table_number ? ` · Table ${printOrder.table_number}` : ''}
                    {printOrder.room_number ? ` · Room ${printOrder.room_number}` : ''}
                  </div>
                </div>
                <div style={{ textAlign: 'right', fontSize: 11 }}>
                  <div>{placed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                  <div>{placed.toLocaleDateString()}</div>
                </div>
              </div>
              {printOrder.customer_name && (
                <div style={{ padding: '6px 0', fontSize: 12 }}>
                  Guest: {printOrder.customer_name}
                </div>
              )}
              <ul
                style={{
                  listStyle: 'none',
                  margin: 0,
                  padding: '6px 0',
                  borderTop: '1px solid #000',
                }}
              >
                {(printOrder.items || []).map((line, i) => (
                  <li
                    key={`${line.item_id}-${i}`}
                    style={{ padding: '5px 0', borderBottom: '1px dotted #000', fontSize: 14 }}
                  >
                    <div>
                      <strong>{line.quantity}×</strong> {line.name}
                    </div>
                    {line.notes && (
                      <div style={{ fontSize: 12, marginTop: 2, paddingLeft: 16 }}>↳ {line.notes}</div>
                    )}
                  </li>
                ))}
              </ul>
              {printOrder.notes && (
                <div style={{ padding: '8px 0', fontSize: 12, borderBottom: '1px solid #000' }}>
                  <strong>NOTE:</strong> {printOrder.notes}
                </div>
              )}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  paddingTop: 10,
                  fontSize: 15,
                  fontWeight: 700,
                }}
              >
                <span>TOTAL</span>
                <span>{formatMoney(printOrder.total_amount || 0, currency)}</span>
              </div>
              <div
                style={{
                  textAlign: 'center',
                  fontSize: 10,
                  marginTop: 14,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                }}
              >
                Powered by QRMenu
              </div>
            </div>
          </div>
        );
      })(), document.body)}
    </div>
  );
}
