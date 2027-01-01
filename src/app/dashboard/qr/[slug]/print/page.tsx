'use client';

import { useEffect, useState, Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Printer, QrCode, Star, ScanLine } from 'lucide-react';

interface QRRecord {
  id: string;
  mode: string;
  label: string | null;
  target_url: string;
  fg_color?: string;
  bg_color?: string;
}

interface RestaurantInfo {
  name: string;
  city: string | null;
  google_review_url: string | null;
}

const MODE_LABEL: Record<string, string> = {
  table: 'Table ordering',
  unified: 'Digital menu',
  hotel_room: 'Room service',
  hotel: 'Room service',
  self_select: 'Self-select',
  tablet_kiosk: 'Kiosk ordering',
  display_only: 'View only',
};

function PrintInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = params.slug as string;

  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [qrs, setQrs] = useState<QRRecord[]>([]);
  const [selected, setSelected] = useState<string>(searchParams.get('qr') || 'all');
  const [images, setImages] = useState<Record<string, string>>({});
  const [reviewImg, setReviewImg] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [restRes, qrRes] = await Promise.all([
          fetch(`/api/restaurants/${slug}`),
          fetch(`/api/qr-codes/${slug}`),
        ]);
        if (!restRes.ok) throw new Error('Restaurant not found');
        const restData = await restRes.json();
        if (cancelled) return;
        setRestaurant({
          name: restData.restaurant.name,
          city: restData.restaurant.city || null,
          google_review_url: restData.restaurant.google_review_url || null,
        });
        if (!qrRes.ok) {
          if (qrRes.status === 403) {
            throw new Error('Open this page from your dashboard to print its QR codes.');
          }
          throw new Error('Could not load QR codes');
        }
        const qrData = await qrRes.json();
        if (cancelled) return;
        setQrs(qrData.qr_codes || []);
        if (searchParams.get('qr') && !(qrData.qr_codes || []).some((q: QRRecord) => q.id === searchParams.get('qr'))) {
          setSelected('all');
        }
      } catch (err) {
        if (!cancelled) setError((err as unknown as Error).message || 'Failed to load');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (slug) load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    let cancelled = false;
    async function build() {
      if (!restaurant || qrs.length === 0) return;
      try {
        const QRCode = (await import('qrcode')).default;
        const opts = {
          width: 640,
          margin: 1,
          color: { dark: '#0b0b0c', light: '#ffffff' },
        };
        const visible = selected === 'all' ? qrs : qrs.filter(q => q.id === selected);
        const next: Record<string, string> = {};
        for (const q of visible) {
          next[q.id] = await QRCode.toDataURL(q.target_url, opts);
        }
        let review = '';
        if (restaurant.google_review_url) {
          review = await QRCode.toDataURL(restaurant.google_review_url, opts);
        }
        if (!cancelled) {
          setImages(next);
          setReviewImg(review);
        }
      } catch {
        // QR rendering failure leaves the placeholders visible
      }
    }
    build();
    return () => {
      cancelled = true;
    };
  }, [restaurant, qrs, selected]);

  const visibleQrs = selected === 'all' ? qrs : qrs.filter(q => q.id === selected);
  const hasReview = !!restaurant?.google_review_url && !!reviewImg;

  if (loading) {
    return (
      <div className="min-h-screen bg-paper px-4 py-10">
        <div className="mx-auto max-w-4xl">
          <div className="skeleton h-10 w-52 rounded-full" />
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="skeleton h-80 rounded-[1.6rem]" />
            <div className="skeleton h-80 rounded-[1.6rem]" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-4">
        <div className="card max-w-md rounded-[2rem] p-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-[30%] bg-ink text-lime">
            <QrCode className="h-6 w-6" />
          </span>
          <p className="mt-4 text-lg font-bold">{error}</p>
          <Link href={`/dashboard/qr/${slug}`} className="btn-dark btn-sm mt-5 inline-flex">
            Back to QR codes
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper">
      <style>{`
        @media print {
          @page { size: auto; margin: 10mm; }
          body { background: #fff !important; }
          .no-print { display: none !important; }
          .poster-page { padding: 0 !important; max-width: none !important; }
          .poster-grid { grid-template-columns: 1fr 1fr !important; gap: 8mm !important; }
          .poster-card {
            break-inside: avoid;
            page-break-inside: avoid;
            box-shadow: none !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>

      {/* Toolbar */}
      <div className="no-print border-b border-ink/[0.06] bg-paper/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Link
            href={`/dashboard/qr/${slug}`}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/10 bg-white/60 px-4 text-[12.5px] font-semibold text-ink/70 transition hover:bg-white hover:text-ink active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" /> QR codes
          </Link>
          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
            {qrs.length > 1 && (
              <select
                value={selected}
                onChange={e => setSelected(e.target.value)}
                aria-label="Choose which QR codes to print"
                className="input-field !h-10 !min-h-10 !w-auto max-w-[220px] !rounded-full !py-0 !text-base sm:!text-[12.5px]"
              >
                <option value="all">All QR codes ({qrs.length})</option>
                {qrs.map(q => (
                  <option key={q.id} value={q.id}>
                    {(MODE_LABEL[q.mode] || q.mode) + (q.label ? ` · ${q.label}` : '')}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => window.print()}
              disabled={visibleQrs.length === 0}
              className="btn-primary btn-sm disabled:opacity-40"
            >
              <Printer className="h-3.5 w-3.5" /> Print posters
            </button>
          </div>
        </div>
      </div>

      <div className="poster-page mx-auto max-w-4xl px-4 py-6 sm:py-8">
        <div className="no-print mb-5">
          <p className="eyebrow">
            <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Table tents &amp; posters
          </p>
          <h1 className="mt-2 text-[clamp(1.9rem,4.5vw,2.6rem)] font-bold leading-none tracking-[-0.04em]">
            Print it. <span className="serif-italic font-normal text-ink/40">Stick it.</span>
          </h1>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-ink/50">
            Two posters per A4 page. Print a few table tents, fold or cut them, and let guests
            scan straight to your menu.
          </p>
        </div>

        {visibleQrs.length === 0 && !hasReview ? (
          <div className="card flex flex-col items-center rounded-[2rem] px-6 py-14 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-[30%] bg-ink text-lime">
              <QrCode className="h-7 w-7" />
            </span>
            <p className="mt-4 text-lg font-bold tracking-tight">Nothing to print yet.</p>
            <p className="mt-1 max-w-sm text-sm text-ink/50">
              Generate a QR code first, then come back here for print-ready posters.
            </p>
            <Link href={`/dashboard/qr/${slug}`} className="btn-primary btn-sm mt-5">
              Create a QR code
            </Link>
          </div>
        ) : (
          <div className="poster-grid grid grid-cols-1 gap-4 sm:grid-cols-2">
            {visibleQrs.map(qr => (
              <article
                key={qr.id}
                className="poster-card relative flex flex-col overflow-hidden rounded-[1.6rem] border-2 border-ink bg-white p-5 text-ink sm:p-6"
              >
                <span className="absolute inset-x-0 top-0 h-1.5 bg-lime" />
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink/50">
                    {restaurant?.name}
                  </p>
                  <span className="shrink-0 rounded-full border border-ink/15 px-2.5 py-1 font-mono text-[8.5px] uppercase tracking-[0.12em] text-ink/55">
                    {MODE_LABEL[qr.mode] || qr.mode}
                  </span>
                </div>
                <h2 className="mt-4 text-[1.7rem] font-bold leading-[0.98] tracking-[-0.04em] sm:text-[2rem]">
                  Scan for the <span className="serif-italic font-normal">menu.</span>
                </h2>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink/50">
                  Point your camera at the code — browse, order and pay at the counter. No app
                  needed.
                </p>
                <div className="mx-auto mt-4 w-full max-w-[220px] rounded-[1.4rem] border border-ink/10 bg-white p-3">
                  {images[qr.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={images[qr.id]} alt={`QR code for ${restaurant?.name}`} className="aspect-square w-full" />
                  ) : (
                    <div className="skeleton aspect-square w-full rounded-xl" />
                  )}
                </div>
                <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                  {qr.mode === 'table' ? (
                    <p className="flex items-baseline gap-2 text-[12px] font-semibold text-ink/60">
                      Table
                      <span className="inline-block w-16 border-b-2 border-dashed border-ink/30" />
                    </p>
                  ) : (
                    <p className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-ink/45">
                      <ScanLine className="h-3 w-3" /> {qr.label || 'Menu QR'}
                    </p>
                  )}
                  <p className="text-end font-mono text-[8.5px] uppercase tracking-[0.14em] text-ink/35">
                    {restaurant?.city || 'Free menu'}
                  </p>
                </div>
              </article>
            ))}

            {hasReview && restaurant?.google_review_url && (
              <article className="poster-card relative flex flex-col overflow-hidden rounded-[1.6rem] border-2 border-ink bg-ink p-5 text-white sm:p-6">
                <span className="absolute inset-x-0 top-0 h-1.5 bg-lime" />
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/50">
                    {restaurant.name}
                  </p>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 font-mono text-[8.5px] uppercase tracking-[0.12em] text-lime">
                    <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> Google review
                  </span>
                </div>
                <h2 className="mt-4 text-[1.7rem] font-bold leading-[0.98] tracking-[-0.04em] sm:text-[2rem]">
                  Loved your meal?
                  <br />
                  <span className="serif-italic font-normal text-lime">Tell the world.</span>
                </h2>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-white/55">
                  Scan with your camera and leave us a review on Google — it takes ten seconds
                  and means the world to our kitchen.
                </p>
                <div className="mx-auto mt-4 w-full max-w-[220px] rounded-[1.4rem] bg-white p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={reviewImg} alt={`QR code to review ${restaurant.name} on Google`} className="aspect-square w-full" />
                </div>
                <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                  <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/45">
                    Scan · Rate · Thanks
                  </p>
                  <p className="text-end font-mono text-[8.5px] uppercase tracking-[0.14em] text-white/35">
                    {restaurant.city || 'Google review'}
                  </p>
                </div>
              </article>
            )}
          </div>
        )}

        <p className="no-print mt-6 text-center text-[11.5px] leading-relaxed text-ink/40">
          Tip: in the print dialog, enable “Background graphics” for crisp ink-and-lime posters.
        </p>
      </div>
    </div>
  );
}

export default function PrintPostersPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-paper px-4 py-10">
          <div className="mx-auto max-w-4xl">
            <div className="skeleton h-10 w-52 rounded-full" />
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="skeleton h-80 rounded-[1.6rem]" />
              <div className="skeleton h-80 rounded-[1.6rem]" />
            </div>
          </div>
        </div>
      }
    >
      <PrintInner />
    </Suspense>
  );
}
