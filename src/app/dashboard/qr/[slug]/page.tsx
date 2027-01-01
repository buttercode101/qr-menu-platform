'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import AppHeader from '@/components/AppHeader';
import { showSuccess, showError } from '@/lib/toast';
import Link from 'next/link';
import {
  QrCode,
  Download,
  Copy,
  ExternalLink,
  Sparkles,
  Link2,
  Check,
  ScanLine,
  UtensilsCrossed,
  Globe,
  BedDouble,
  Tablet,
  Hand,
  Eye,
  Printer,
  type LucideIcon,
} from 'lucide-react';

interface QRRecord {
  id: string;
  mode: string;
  label: string | null;
  target_url: string;
  fg_color?: string;
  bg_color?: string;
  scans: number;
  created_at: string;
  qr_url?: string;
}

const MODES: { value: string; label: string; icon: LucideIcon; desc: string; glow: string }[] = [
  { value: 'table', label: 'Table', icon: UtensilsCrossed, desc: 'Dine-in tables', glow: '#c9f24d' },
  { value: 'unified', label: 'Unified', icon: Globe, desc: 'One code for all', glow: '#6c5cff' },
  { value: 'hotel_room', label: 'Hotel / Room', icon: BedDouble, desc: 'Room service', glow: '#56c8f5' },
  { value: 'tablet_kiosk', label: 'Tablet / Kiosk', icon: Tablet, desc: 'Counter kiosk', glow: '#ff6a4a' },
  { value: 'self_select', label: 'Self-Select', icon: Hand, desc: 'Pick & send', glow: '#f0b93a' },
  { value: 'display_only', label: 'Display Only', icon: Eye, desc: 'View-only menu', glow: '#e768c8' },
];

const MODE_LABEL: Record<string, string> = Object.fromEntries(MODES.map(m => [m.value, m.label]));

function formatDate(value: string) {
  if (!value) return '';
  const d = new Date(value.includes('T') ? value : value.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function QRPage() {
  const params = useParams();
  const router = useRouter();
  const slug = params.slug as string;

  const [restaurantName, setRestaurantName] = useState('');
  const [qrCodes, setQrCodes] = useState<QRRecord[]>([]);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState('table');
  const [targetUrl, setTargetUrl] = useState('');
  const [genError, setGenError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [latest, setLatest] = useState<{ id: string; mode: string; target_url: string; qr_url: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [origin] = useState<string>(() => (typeof window !== 'undefined' ? window.location.origin : ''));
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function load() {
      try {
        const restRes = await fetch(`/api/restaurants/${slug}`);
        const restData = await restRes.json();
        if (!restData.restaurant) throw new Error('Restaurant not found');
        setRestaurantName(restData.restaurant.name);

        const res = await fetch(`/api/qr-codes/${slug}`);
        if (res.status === 403) {
          throw new Error('Open this restaurant from your dashboard to manage its QR codes.');
        }
        const data = await res.json();
        setQrCodes(data.qr_codes || []);
      } catch (err) {
        setError((err as unknown as Error).message || 'Failed to load QR codes');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [slug]);

  // Pre-fill the live menu URL once we know the origin
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setTimeout(() => setTargetUrl(prev => prev || `${window.location.origin}/m/${slug}?mode=${mode}`), 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Generate preview images client-side for saved QR codes that don't have one yet
  useEffect(() => {
    let cancelled = false;
    async function renderPreviews() {
      const missing = qrCodes.filter(q => !previews[q.id] && !q.qr_url);
      if (missing.length === 0) return;
      try {
        const QRCode = (await import('qrcode')).default;
        for (const rec of missing) {
          const url = await QRCode.toDataURL(rec.target_url, {
            width: 480,
            margin: 2,
            color: { dark: rec.fg_color || '#0b0b0c', light: rec.bg_color || '#ffffff' },
          });
          if (cancelled) return;
          setPreviews(prev => ({ ...prev, [rec.id]: url }));
        }
      } catch (err) {
        console.error('Failed to render QR previews:', err);
      }
    }
    renderPreviews();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrCodes]);

  const fillLiveUrl = useCallback(() => {
    if (typeof window === 'undefined') return;
    setTargetUrl(`${window.location.origin}/m/${slug}?mode=${mode}`);
    showSuccess('Live menu URL filled in.');
  }, [slug, mode]);

  // Switching mode keeps a live-menu URL in sync; custom URLs are left alone.
  function chooseMode(next: string) {
    setMode(next);
    setGenError(null);
    const base = origin || (typeof window !== 'undefined' ? window.location.origin : '');
    if (base && (!targetUrl.trim() || targetUrl.startsWith(`${base}/m/${slug}`))) {
      setTargetUrl(`${base}/m/${slug}?mode=${next}`);
    }
  }

  async function generateQr() {
    if (!targetUrl.trim()) {
      setGenError('Target URL is required');
      return;
    }
    setGenerating(true);
    setGenError(null);
    try {
      const res = await fetch(`/api/qr-codes/${slug}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, target_url: targetUrl.trim() }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const msg = data.error || 'Failed to generate QR code';
        setGenError(msg);
        showError(msg);
        return;
      }
      const data = await res.json();
      const qrUrl: string = data.qr_url || '';
      if (qrUrl) {
        setPreviews(prev => ({ ...prev, [data.id]: qrUrl }));
      }
      setLatest({ id: data.id, mode: data.mode, target_url: data.target_url, qr_url: qrUrl });

      const listRes = await fetch(`/api/qr-codes/${slug}`);
      const listData = await listRes.json();
      setQrCodes(listData.qr_codes || []);
      setTargetUrl(data.target_url);
      showSuccess(`QR code ready for ${MODE_LABEL[data.mode] || data.mode}.`);
      // On phones the preview sits below the generator — bring it into view.
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setTimeout(() => previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
      }
    } catch (err) {
      const msg = (err as unknown as Error).message || 'Network error';
      setGenError(msg);
      showError(msg);
    } finally {
      setGenerating(false);
    }
  }

  async function copyLink(url: string, id: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      showSuccess('Link copied to clipboard.');
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      showError('Could not copy link.');
    }
  }

  function downloadQr(dataUrl: string, recMode: string, id: string) {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `qr-${recMode}-${slug}-${id.slice(0, 6)}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showSuccess('QR code downloaded.');
  }

  const savedFallback = qrCodes[0]
    ? {
        id: qrCodes[0].id,
        mode: qrCodes[0].mode,
        target_url: qrCodes[0].target_url,
        qr_url: qrCodes[0].qr_url || previews[qrCodes[0].id] || '',
      }
    : null;
  const featured = latest || savedFallback;
  const latestQr = featured?.qr_url || '';
  const selectedMode = MODES.find(m => m.value === mode)!;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-paper">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="orb orb-violet left-[-12%] top-[-8%] h-[420px] w-[420px] opacity-40" />
        <div className="orb orb-lime right-[-10%] top-[30%] h-[420px] w-[420px] opacity-40" />
      </div>

      <AppHeader slug={slug} title="QR codes" eyebrow={restaurantName || slug} />

      {!loading && error && !restaurantName ? (
        <div className="wrap relative py-16">
          <div className="card mx-auto flex max-w-md flex-col items-center rounded-[2rem] px-6 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-[30%] bg-ink text-lime">
              <QrCode className="h-6 w-6" />
            </span>
            <p className="mt-4 text-lg font-bold">{error}</p>
            <p className="mt-1 text-sm text-ink/60">
              QR codes live inside the dashboard for the restaurant that created them.
            </p>
            <button onClick={() => router.push('/dashboard')} className="btn-dark btn-sm mt-5">
              Back to dashboard
            </button>
          </div>
        </div>
      ) : (

      <div className="wrap relative py-6 sm:py-8">
        {/* Heading */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Scan-powered menus
            </p>
            <h1 className="mt-3 text-[clamp(2.2rem,5vw,3.4rem)] font-bold leading-[0.95] tracking-[-0.045em]">
              Six ways to get <span className="serif-italic font-normal">scanned.</span>
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-ink/60 sm:text-[15px]">
              Pick a mode, point it at your menu, and print it on everything. Every QR code is
              free, unlimited, and ready to download.
            </p>
          </div>
          <Link
            href={`/dashboard/qr/${slug}/print`}
            className="btn-outline btn-sm shrink-0"
          >
            <Printer className="h-3.5 w-3.5" /> Print posters
          </Link>
        </div>

        {error && (
          <div className="mb-5 rounded-2xl border border-coral/30 bg-coral-soft px-4 py-3 text-sm text-[#b13217]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* Generator */}
          <div className="card relative overflow-hidden rounded-[2rem] p-5 sm:p-7">
            <div
              className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full opacity-40 blur-3xl"
              style={{ background: 'radial-gradient(circle, #c9f24d99, transparent 70%)' }}
            />
            <div className="relative mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold tracking-[-0.02em]">1. Pick a QR mode</h2>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink/60">All free</span>
            </div>

            <div className="relative grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {MODES.map(m => {
                const active = mode === m.value;
                return (
                  <button
                    key={m.value}
                    onClick={() => chooseMode(m.value)}
                    className={`group relative flex min-h-[64px] items-center gap-2 overflow-hidden rounded-2xl p-2.5 text-left transition-all duration-300 active:scale-[0.98] sm:gap-2.5 sm:p-3 ${
                      active
                        ? 'bg-ink text-paper shadow-[0_14px_30px_-16px_rgba(11,11,12,0.8)]'
                        : 'bg-white/55 ring-1 ring-ink/[0.07] hover:bg-white hover:ring-ink/15'
                    }`}
                  >
                    {active && (
                      <span
                        className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-60 blur-xl"
                        style={{ background: `radial-gradient(circle, ${m.glow}, transparent 70%)` }}
                      />
                    )}
                    <span
                      className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[30%] sm:h-10 sm:w-10 ${
                        active ? 'bg-white/10 text-lime' : 'bg-paper text-ink/70'
                      }`}
                    >
                      <m.icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
                    </span>
                    <span className="relative min-w-0 flex-1">
                      <span className={`block text-[12px] font-bold leading-tight sm:text-[12.5px] ${active ? 'text-lime' : ''}`}>
                        {m.label}
                      </span>
                      <span className={`mt-0.5 block truncate text-[10px] leading-tight ${active ? 'text-white/60' : 'text-ink/60'}`}>
                        {m.desc}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative mt-6 mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold tracking-[-0.02em]">2. Where should it point?</h2>
              <button
                onClick={fillLiveUrl}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-lime px-3.5 text-[11.5px] font-bold text-ink ring-1 ring-ink/70 transition hover:bg-ink hover:text-lime active:scale-95"
              >
                <Link2 className="h-3 w-3" /> Use my live menu
              </button>
            </div>

            <div className="relative">
              <label htmlFor="qr-url" className="label">Target URL</label>
              <div className="relative">
                <Link2 className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/60" />
                <input
                  id="qr-url"
                  type="url"
                  value={targetUrl}
                  onChange={e => setTargetUrl(e.target.value)}
                  placeholder={`${origin || 'https://your-menu'}/m/${slug}?mode=${mode}`}
                  className="input-field !py-3.5 !pl-11"
                />
              </div>
              <p className="mt-1.5 text-[11.5px] text-ink/60">
                Defaults to your live menu with the <span className="font-semibold text-ink/60">{selectedMode.label}</span> mode baked in.
              </p>
            </div>

            {genError && (
              <div className="relative mt-3 rounded-2xl border border-coral/30 bg-coral-soft px-4 py-3 text-sm text-[#b13217]">
                {genError}
              </div>
            )}

            <div className="relative mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <button
                onClick={generateQr}
                disabled={generating || !targetUrl.trim()}
                className="btn-primary !py-3.5 sm:min-w-[190px] disabled:opacity-45"
              >
                {generating ? (
                  <>
                    <svg className="h-4 w-4 animate-spin-slow" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                    </svg>
                    Generating…
                  </>
                ) : (
                  <>
                    <QrCode className="h-4 w-4" /> Generate QR code
                  </>
                )}
              </button>
              <p className="text-[11.5px] leading-snug text-ink/60">
                PNG · 512px · print-ready. Unlimited codes, no watermark.
              </p>
            </div>
          </div>

          {/* Preview */}
          <div ref={previewRef} className="glass-dark sheen relative flex scroll-mt-24 flex-col overflow-hidden rounded-[2rem] p-5 sm:p-6 lg:sticky lg:top-24 lg:self-start">
            <div className="absolute inset-0 bg-dots-light opacity-25" />
            <div
              className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full opacity-60 blur-3xl"
              style={{ background: 'radial-gradient(circle, #6c5cff55, transparent 70%)' }}
            />
            <div className="relative flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/60">Your QR code</p>
              <span className="chip chip-lime chip-mono">
                <span className="h-1.5 w-1.5 rounded-full bg-ink" /> Ready to scan
              </span>
            </div>

            <div className="relative mx-auto mt-5 w-full max-w-[240px]">
              <div className="rounded-[1.8rem] bg-white p-4 shadow-[0_24px_50px_-20px_rgba(0,0,0,0.7)]">
                {latestQr ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={latestQr} alt="Generated QR code" className="aspect-square w-full rounded-xl" />
                ) : (
                  <div className="flex aspect-square w-full flex-col items-center justify-center rounded-xl bg-paper text-center">
                    <span className="flex h-16 w-16 items-center justify-center rounded-[30%] bg-ink text-lime">
                      <ScanLine className="h-7 w-7" />
                    </span>
                    <p className="mt-3 px-4 text-[11px] font-medium leading-snug text-ink/60">
                      Your QR code will appear here after you generate it.
                    </p>
                  </div>
                )}
              </div>
              {latestQr && (
                <span className="absolute -right-2 -top-2 flex h-9 w-9 items-center justify-center rounded-full bg-lime text-ink shadow-lg animate-pop-in">
                  <Sparkles className="h-4 w-4" />
                </span>
              )}
            </div>

            {featured ? (
              <div className="relative mt-5 space-y-2.5">
                <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-2.5">
                  <span className="text-[11px] text-white/60">Mode</span>
                  <span className="text-[12px] font-semibold text-lime">{MODE_LABEL[featured.mode] || featured.mode}</span>
                </div>
                <p className="truncate rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-2.5 font-mono text-[10.5px] text-white/60">
                  {featured.target_url}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => downloadQr(featured.qr_url, featured.mode, featured.id)}
                    disabled={!latestQr}
                    className="btn-primary btn-sm !py-3 disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5" /> Download
                  </button>
                  <button
                    onClick={() => copyLink(featured.target_url, featured.id)}
                    className="btn-outline btn-sm !border-white/15 !bg-white/[0.06] !py-3 !text-white hover:!bg-lime hover:!text-ink"
                  >
                    {copiedId === featured.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedId === featured.id ? 'Copied' : 'Copy link'}
                  </button>
                </div>
              </div>
            ) : (
              <p className="relative mt-5 text-center text-[12px] leading-relaxed text-white/60">
                Pick a mode, paste your link, hit generate. It&apos;ll show up here instantly.
              </p>
            )}
          </div>
        </div>

        {/* Saved QR codes */}
        <div className="mt-10">
          <div className="mb-4 flex items-end justify-between">
            <div>
              <p className="eyebrow">
                <span className="h-1.5 w-1.5 rounded-full bg-violet" /> Your collection
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-[-0.03em]">
                Saved QR codes <span className="font-mono text-sm font-normal text-ink/60">({qrCodes.length})</span>
              </h2>
            </div>
          </div>

          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map(i => (
                <div key={i} className="skeleton h-[340px] rounded-[2rem]" />
              ))}
            </div>
          ) : qrCodes.length === 0 ? (
            <div className="card flex flex-col items-center rounded-[2rem] px-6 py-14 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-[30%] bg-ink text-lime">
                <QrCode className="h-7 w-7" />
              </span>
              <p className="mt-4 text-lg font-bold tracking-tight">No QR codes yet.</p>
              <p className="mt-1 max-w-sm text-sm text-ink/60">
                Generate your first one above — it takes about five seconds and yes, it&apos;s free.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {qrCodes.map((qr, idx) => {
                const qrImg = qr.qr_url || previews[qr.id];
                const ModeIcon = MODES.find(m => m.value === qr.mode)?.icon || QrCode;
                return (
                  <div
                    key={qr.id}
                    className="card card-hover flex flex-col rounded-[1.9rem] p-4 animate-fade-in-up"
                    style={{ animationDelay: `${Math.min(idx * 50, 250)}ms` }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="chip chip-ink chip-mono">
                          <ModeIcon className="h-3 w-3" />
                          {MODE_LABEL[qr.mode] || qr.mode}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink/60">
                        {qr.scans || 0} scans
                      </span>
                    </div>

                    <div className="mt-4 rounded-[1.4rem] bg-white p-3 shadow-[inset_0_0_0_1px_rgba(11,11,12,0.05)]">
                      {qrImg ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={qrImg} alt={`QR code for ${qr.target_url}`} className="mx-auto aspect-square w-full max-w-[210px] rounded-xl" />
                      ) : (
                        <div className="skeleton mx-auto aspect-square w-full max-w-[210px] rounded-xl" />
                      )}
                    </div>

                    <p className="mt-3 truncate rounded-full bg-ink/[0.04] px-3 py-2 font-mono text-[10.5px] text-ink/60">
                      {qr.target_url}
                    </p>

                    <div className="mt-2 flex items-center justify-between text-[11px] text-ink/60">
                      <span>{qr.label || 'Menu QR'}</span>
                      <span>{formatDate(qr.created_at)}</span>
                    </div>

                    <div className="mt-4 grid grid-cols-[1fr_auto_auto_auto] gap-2">
                      <button
                        onClick={() => qrImg && downloadQr(qrImg, qr.mode, qr.id)}
                        disabled={!qrImg}
                        className="btn-primary btn-sm disabled:opacity-40"
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </button>
                      <Link
                        href={`/dashboard/qr/${slug}/print?qr=${qr.id}`}
                        className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/10 bg-white/60 transition hover:bg-ink hover:text-lime active:scale-95"
                        aria-label="Print poster for this QR code"
                        title="Print poster"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        onClick={() => copyLink(qr.target_url, qr.id)}
                        className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/10 bg-white/60 transition hover:bg-ink hover:text-lime active:scale-95"
                        aria-label="Copy link"
                      >
                        {copiedId === qr.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                      <a
                        href={qr.target_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/10 bg-white/60 transition hover:bg-ink hover:text-lime active:scale-95"
                        aria-label="Open target URL"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
