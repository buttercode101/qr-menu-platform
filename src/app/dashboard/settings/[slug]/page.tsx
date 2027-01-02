'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import AppHeader from '@/components/AppHeader';
import { showSuccess, showError } from '@/lib/toast';
import { CURRENCIES } from '@/lib/format';
import { LANGUAGES, type LangCode } from '@/lib/i18n';
import { MENU_TEMPLATES, type TemplateId } from '@/lib/templates';
import {
  CircleAlert,
  Copy,
  Check,
  Save,
  KeyRound,
  Globe,
  Coins,
  Store,
  ExternalLink,
  Volume2,
  VolumeX,
  Palette,
  Sparkles,
  RefreshCw,
} from 'lucide-react';

interface SettingsForm {
  name: string;
  description: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  email: string;
  website: string;
  logo_url: string;
  hero_image_url: string;
  currency: string;
  google_review_url: string;
  accepting_orders: boolean;
  template: TemplateId;
}

function parseLangs(raw: string | null | undefined, primary: string | null | undefined): LangCode[] {
  let list: LangCode[] = [];
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      list = parsed.filter((c): c is LangCode => LANGUAGES.some(l => l.code === c));
    }
  } catch {
    list = [];
  }
  if (primary && LANGUAGES.some(l => l.code === primary) && !list.includes(primary as LangCode)) {
    list.unshift(primary as LangCode);
  }
  if (list.length === 0) list = ['en'];
  return Array.from(new Set(list));
}

export default function SettingsPage() {
  const params = useParams();
  const router = useRouter();
  const slug = params.slug as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [restaurantName, setRestaurantName] = useState('');
  const [form, setForm] = useState<SettingsForm>({
    name: '',
    description: '',
    address: '',
    city: '',
    state: '',
    zip: '',
    phone: '',
    email: '',
    website: '',
    logo_url: '',
    hero_image_url: '',
    currency: 'USD',
    google_review_url: '',
    accepting_orders: true,
    template: 'glass',
  });
  const [languages, setLanguages] = useState<LangCode[]>(['en']);
  const [primaryLang, setPrimaryLang] = useState<LangCode>('en');
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [recoveryUnavailable, setRecoveryUnavailable] = useState(false);
  const [copied, setCopied] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);
  const [origin] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return window.location.origin;
  });
  const [soundOn, setSoundOn] = useState<boolean>(() => {
    try {
      if (typeof window === 'undefined') return true;
      return localStorage.getItem('qr_order_sound') !== '0';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [restRes, accessRes] = await Promise.all([
          fetch(`/api/restaurants/${slug}`),
          fetch(`/api/restaurants/${slug}/access`),
        ]);
        if (!restRes.ok) {
          if (!cancelled) setError('We couldn’t find that restaurant.');
          return;
        }
        const restData = await restRes.json();
        const r = restData.restaurant;
        if (cancelled || !r) return;
        setRestaurantName(r.name);
        setForm({
          name: r.name || '',
          description: r.description || '',
          address: r.address || '',
          city: r.city || '',
          state: r.state || '',
          zip: r.zip || '',
          phone: r.phone || '',
          email: r.email || '',
          website: r.website || '',
          logo_url: r.logo_url || '',
          hero_image_url: r.hero_image_url || '',
          currency: r.currency || 'USD',
          google_review_url: r.google_review_url || '',
          accepting_orders: r.accepting_orders !== 0,
          template: MENU_TEMPLATES.some(t => t.id === r.template) ? (r.template as TemplateId) : 'glass',
        });
        const langs = parseLangs(r.languages, r.primary_language);
        setLanguages(langs);
        setPrimaryLang(
          r.primary_language && langs.includes(r.primary_language as LangCode)
            ? (r.primary_language as LangCode)
            : langs[0]
        );

        if (accessRes.ok) {
          const accessData = await accessRes.json();
          if (!cancelled) setRecoveryKey(accessData.recovery_key || null);
        } else {
          if (!cancelled) setRecoveryUnavailable(true);
        }
      } catch {
        if (!cancelled) setError('Network error while loading settings.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (slug) load();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const recoveryLink = useMemo(
    () => (recoveryKey ? `${origin}/recover?key=${encodeURIComponent(recoveryKey)}` : ''),
    [recoveryKey, origin]
  );

  function toggleLanguage(code: LangCode) {
    setLanguages(prev => {
      if (prev.includes(code)) {
        if (prev.length === 1) return prev; // at least one language stays on
        const next = prev.filter(l => l !== code);
        if (primaryLang === code) setPrimaryLang(next[0]);
        return next;
      }
      return [...prev, code];
    });
  }

  async function handleSave(e?: React.FormEvent) {
    e?.preventDefault();
    if (saving) return;
    if (!form.name.trim()) {
      showError('Your restaurant needs a name.');
      return;
    }
    if (form.google_review_url.trim() && !/^https?:\/\//i.test(form.google_review_url.trim())) {
      showError('The Google review link should start with https://');
      return;
    }
    setSaving(true);
    try {
      const orderedLangs = [primaryLang, ...languages.filter(l => l !== primaryLang)];
      const res = await fetch(`/api/restaurants/${slug}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          name: form.name.trim(),
          languages: orderedLangs,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showError(data.error || 'Could not save settings. Try again.');
        return;
      }
      setSavedAt(Date.now());
      setRestaurantName(form.name.trim());
      showSuccess('Saved — your menu is updated everywhere.');
    } catch {
      showError('Network error — settings not saved.');
    } finally {
      setSaving(false);
    }
  }

  async function copyRecoveryLink() {
    if (!recoveryLink) return;
    try {
      await navigator.clipboard.writeText(recoveryLink);
      setCopied(true);
      showSuccess('Recovery link copied. Keep it somewhere safe.');
      setTimeout(() => setCopied(false), 2200);
    } catch {
      showError('Could not copy automatically — select and copy the link.');
    }
  }

  async function rotateRecoveryLink() {
    if (rotatingKey) return;
    if (
      !confirm(
        'Replace your recovery link? The old link stops working immediately, and anyone using it will lose access.'
      )
    ) {
      return;
    }
    setRotatingKey(true);
    try {
      const res = await fetch(`/api/restaurants/${slug}/access`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showError(data.error || 'Could not rotate the recovery link.');
        return;
      }
      setRecoveryKey(data.recovery_key || null);
      setCopied(false);
      showSuccess('Recovery link replaced. Save the new link now.');
    } catch {
      showError('Network error — recovery link not changed.');
    } finally {
      setRotatingKey(false);
    }
  }

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    try {
      localStorage.setItem('qr_order_sound', next ? '1' : '0');
      window.dispatchEvent(new CustomEvent('qr-order-sound', { detail: next }));
    } catch {
      // ignore
    }
    showSuccess(next ? 'New order sound is on.' : 'New order sound is muted.');
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-paper">
        <div className="wrap py-8">
          <div className="skeleton h-16 w-64 rounded-full" />
          <div className="mx-auto mt-6 max-w-3xl space-y-4">
            <div className="skeleton h-40 rounded-[2rem]" />
            <div className="skeleton h-64 rounded-[2rem]" />
            <div className="skeleton h-44 rounded-[2rem]" />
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

  const inputCls = 'input-field';

  return (
    <div className="relative min-h-screen overflow-x-clip bg-paper">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="orb orb-lime right-[-14%] top-[-10%] h-[420px] w-[420px] opacity-40" />
        <div className="orb orb-violet bottom-[10%] left-[-14%] h-[420px] w-[420px] opacity-30" />
      </div>

      <AppHeader slug={slug} title="Settings" eyebrow={restaurantName || slug} />

      <div className="wrap relative py-6 sm:py-8">
        <div className="mx-auto max-w-3xl">
          {/* Heading */}
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="eyebrow">
                <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Restaurant settings
              </p>
              <h1 className="mt-2 text-[clamp(2rem,4.5vw,3rem)] font-bold leading-none tracking-[-0.045em]">
                Make it <span className="serif-italic font-normal text-ink/60">yours.</span>
              </h1>
              <p className="mt-2 max-w-md text-sm text-ink/60">
                Currency, languages, ordering status and guest details — all in one place.
              </p>
            </div>
            <button
              onClick={() => handleSave()}
              disabled={saving}
              className="btn-primary btn-sm shrink-0 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving…' : savedAt ? 'Saved' : 'Save changes'}
            </button>
          </div>

          <form onSubmit={handleSave} className="space-y-4 pb-16">
            {/* Ordering status */}
            <section className="card rounded-[2rem] p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
                    Live ordering
                  </p>
                  <h2 className="mt-1 text-xl font-bold tracking-[-0.02em]">Accepting orders</h2>
                  <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-ink/60">
                    Pause online ordering during a rush or between services — guests can still
                    browse your menu.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, accepting_orders: !f.accepting_orders }))}
                  role="switch"
                  aria-checked={form.accepting_orders}
                  aria-label="Accepting orders"
                  className={`relative h-8 w-14 shrink-0 rounded-full transition ${
                    form.accepting_orders ? 'bg-ink' : 'bg-ink/15'
                  }`}
                >
                  <span
                    className={`absolute top-1 flex h-6 w-6 items-center justify-center rounded-full transition-all ${
                      form.accepting_orders
                        ? 'start-7 bg-lime text-ink'
                        : 'start-1 bg-white text-ink/60'
                    }`}
                  >
                    {form.accepting_orders ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    ) : null}
                  </span>
                </button>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-ink/[0.06] pt-4">
                <button
                  type="button"
                  onClick={toggleSound}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-[12px] font-semibold transition active:scale-95 ${
                    soundOn
                      ? 'border-ink/10 bg-white/60 text-ink/65 hover:bg-white'
                      : 'border-coral/30 bg-coral-soft text-[#b13217]'
                  }`}
                >
                  {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                  {soundOn ? 'New order sound on' : 'New order sound off'}
                </button>
                <span className="text-[11.5px] text-ink/60">
                  Plays a chime in your dashboard when a ticket arrives.
                </span>
              </div>
            </section>

            {/* Menu design templates */}
            <section className="card rounded-[2rem] p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-lime">
                    <Palette className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
                      Menu design
                    </p>
                    <h2 className="text-xl font-bold tracking-[-0.02em]">
                      Pick a look. <span className="serif-italic font-normal">Stand out.</span>
                    </h2>
                  </div>
                </div>
                <Link
                  href={`/m/${slug}`}
                  target="_blank"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-ink/10 bg-white/60 px-3.5 text-[12px] font-semibold text-ink/65 transition hover:bg-white active:scale-95"
                >
                  Preview live <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
              <p className="mt-2 max-w-lg text-[12.5px] leading-relaxed text-ink/60">
                Six art-directed themes built for real restaurants — each one restyles the hero,
                cards, typography and accents on your public menu. Switch anytime, no rebuild.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {MENU_TEMPLATES.map(tpl => {
                  const selected = form.template === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setForm(f => ({ ...f, template: tpl.id }))}
                      aria-pressed={selected}
                      className={`group relative overflow-hidden rounded-[1.35rem] border p-2 text-left transition active:scale-[0.98] ${
                        selected
                          ? 'border-ink bg-white shadow-[0_14px_34px_-18px_rgba(11,11,12,0.5)] ring-2 ring-ink'
                          : 'border-ink/[0.08] bg-white/50 hover:border-ink/25 hover:bg-white/80'
                      }`}
                    >
                      <div
                        className="relative h-[92px] overflow-hidden rounded-[0.95rem]"
                        style={{ background: tpl.bg }}
                      >
                        <div
                          className="h-[38px] w-full px-2.5 pt-2.5"
                          style={{
                            background: `linear-gradient(145deg, ${tpl.hero[0]}, ${tpl.hero[1]})`,
                          }}
                        >
                          <div className="h-1.5 w-14 rounded-full" style={{ background: tpl.accent }} />
                          <div className="mt-1.5 h-1 w-20 rounded-full bg-white/45" />
                        </div>
                        <div className="space-y-1.5 p-2">
                          {[0.72, 0.55, 0.64].map((w, i) => (
                            <div
                              key={i}
                              className="flex items-center gap-1.5 rounded-lg px-1.5 py-1"
                              style={{
                                background: tpl.card,
                                border: `1px solid color-mix(in srgb, ${tpl.ink} 9%, transparent)`,
                              }}
                            >
                              <span
                                className="h-3.5 w-3.5 shrink-0 rounded-md"
                                style={{ background: i === 1 ? tpl.accent : `${tpl.ink}22` }}
                              />
                              <span
                                className="h-1.5 rounded-full"
                                style={{ width: `${w * 70}%`, background: `${tpl.ink}55` }}
                              />
                            </div>
                          ))}
                        </div>
                        {selected && (
                          <span className="absolute end-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-white text-ink shadow">
                            <Check className="h-3 w-3" strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <div className="mt-2 px-0.5 pb-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <p className="truncate text-[12.5px] font-bold tracking-[-0.01em]">
                            {tpl.name}
                          </p>
                          <span className="flex shrink-0 -space-x-1">
                            {tpl.swatches.slice(0, 3).map(c => (
                              <span
                                key={c}
                                className="h-2.5 w-2.5 rounded-full ring-1 ring-white"
                                style={{ background: c }}
                              />
                            ))}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-[10.5px] text-ink/60">{tpl.tagline}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-2xl bg-ink/[0.04] px-3.5 py-2.5 text-[11.5px] text-ink/60">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-ink/60" />
                <span>
                  Selected: <strong className="font-semibold text-ink">{MENU_TEMPLATES.find(t => t.id === form.template)?.name}</strong>.
                  Save changes to publish it to every QR code.
                </span>
              </div>
            </section>

            {/* Profile */}
            <section className="card rounded-[2rem] p-5 sm:p-6">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-lime">
                  <Store className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
                    Guest-facing
                  </p>
                  <h2 className="text-xl font-bold tracking-[-0.02em]">Restaurant profile</h2>
                </div>
              </div>

              <div className="mt-5 space-y-3.5">
                <div>
                  <label htmlFor="set-name" className="label">Restaurant name</label>
                  <input
                    id="set-name"
                    type="text"
                    value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    maxLength={120}
                    className={inputCls}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="set-desc" className="label">
                    Short description{' '}
                    <span className="normal-case tracking-normal text-ink/60">(optional)</span>
                  </label>
                  <textarea
                    id="set-desc"
                    value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    rows={2}
                    maxLength={600}
                    placeholder="Wood-fired pizza, natural wine and a very serious tiramisu."
                    className="input-field resize-none"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="set-phone" className="label">
                      Phone <span className="normal-case tracking-normal text-ink/60">(optional)</span>
                    </label>
                    <input
                      id="set-phone"
                      type="tel"
                      value={form.phone}
                      onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                      placeholder="+1 555 0142"
                      maxLength={40}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="set-email" className="label">
                      Email <span className="normal-case tracking-normal text-ink/60">(optional)</span>
                    </label>
                    <input
                      id="set-email"
                      type="email"
                      value={form.email}
                      onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                      placeholder="hello@restaurant.com"
                      maxLength={120}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="set-address" className="label">
                    Address <span className="normal-case tracking-normal text-ink/60">(optional)</span>
                  </label>
                  <input
                    id="set-address"
                    type="text"
                    value={form.address}
                    onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                    placeholder="128 Market Street"
                    maxLength={200}
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-[1fr_100px_100px]">
                  <div>
                    <label htmlFor="set-city" className="label">City</label>
                    <input
                      id="set-city"
                      type="text"
                      value={form.city}
                      onChange={e => setForm(f => ({ ...f, city: e.target.value }))}
                      placeholder="San Francisco"
                      maxLength={80}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="set-state" className="label">State</label>
                    <input
                      id="set-state"
                      type="text"
                      value={form.state}
                      onChange={e => setForm(f => ({ ...f, state: e.target.value }))}
                      placeholder="CA"
                      maxLength={40}
                      className={inputCls}
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label htmlFor="set-zip" className="label">ZIP</label>
                    <input
                      id="set-zip"
                      type="text"
                      value={form.zip}
                      onChange={e => setForm(f => ({ ...f, zip: e.target.value }))}
                      placeholder="94103"
                      maxLength={20}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="set-logo" className="label">
                      Logo URL <span className="normal-case tracking-normal text-ink/60">(optional)</span>
                    </label>
                    <input
                      id="set-logo"
                      type="url"
                      value={form.logo_url}
                      onChange={e => setForm(f => ({ ...f, logo_url: e.target.value }))}
                      placeholder="https://…"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="set-website" className="label">
                      Website <span className="normal-case tracking-normal text-ink/60">(optional)</span>
                    </label>
                    <input
                      id="set-website"
                      type="url"
                      value={form.website}
                      onChange={e => setForm(f => ({ ...f, website: e.target.value }))}
                      placeholder="https://restaurant.com"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="set-hero" className="label">
                    Cover image URL{' '}
                    <span className="normal-case tracking-normal text-ink/60">(optional)</span>
                  </label>
                  <input
                    id="set-hero"
                    type="url"
                    value={form.hero_image_url}
                    onChange={e => setForm(f => ({ ...f, hero_image_url: e.target.value }))}
                    placeholder="https://…"
                    className={inputCls}
                  />
                  <p className="mt-1.5 text-[11px] text-ink/60">
                    A wide, moody photo works best — it sits behind your restaurant name.
                  </p>
                </div>
              </div>
            </section>

            {/* Money + languages */}
            <section className="card rounded-[2rem] p-5 sm:p-6">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-lime">
                  <Coins className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
                    Menu experience
                  </p>
                  <h2 className="text-xl font-bold tracking-[-0.02em]">Currency &amp; languages</h2>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="set-currency" className="label">Currency</label>
                  <select
                    id="set-currency"
                    value={form.currency}
                    onChange={e => setForm(f => ({ ...f, currency: e.target.value }))}
                    className={inputCls}
                  >
                    {CURRENCIES.map(c => (
                      <option key={c.code} value={c.code}>
                        {c.code} · {c.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-[11px] text-ink/60">
                    Prices on your menu and orders display in this currency.
                  </p>
                </div>
                <div>
                  <label htmlFor="set-primary-lang" className="label">Primary language</label>
                  <select
                    id="set-primary-lang"
                    value={primaryLang}
                    onChange={e => setPrimaryLang(e.target.value as LangCode)}
                    className={inputCls}
                  >
                    {languages.map(code => (
                      <option key={code} value={code}>
                        {LANGUAGES.find(l => l.code === code)?.label || code}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-[11px] text-ink/60">
                    The first language guests see when they open your menu.
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <p className="label">
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5" /> Menu languages
                  </span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {LANGUAGES.map(l => {
                    const on = languages.includes(l.code);
                    return (
                      <button
                        key={l.code}
                        type="button"
                        onClick={() => toggleLanguage(l.code)}
                        aria-pressed={on}
                        className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold transition active:scale-95 ${
                          on
                            ? 'border-ink bg-lime text-ink'
                            : 'border-ink/10 bg-white/60 text-ink/60 hover:bg-white'
                        }`}
                      >
                        {on && <Check className="h-3 w-3" />}
                        {l.label}
                        {on && l.code === primaryLang && (
                          <span className="rounded-full bg-ink px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.08em] text-lime">
                            Primary
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2.5 text-[11px] leading-relaxed text-ink/60">
                  Guests get a language switcher with fully translated menu controls. Dish names
                  and descriptions fall back to your primary language unless translated.
                </p>
              </div>
            </section>

            {/* Google reviews */}
            <section className="card rounded-[2rem] p-5 sm:p-6">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">
                Reputation
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-[-0.02em]">Google reviews</h2>
              <p className="mt-1 max-w-lg text-[12.5px] leading-relaxed text-ink/60">
                Add your Google review link and guests will see a one-tap “Rate us on Google”
                button on your menu and after they order.
              </p>
              <div className="mt-4">
                <label htmlFor="set-review" className="label">
                  Google review link{' '}
                  <span className="normal-case tracking-normal text-ink/60">(optional)</span>
                </label>
                <input
                  id="set-review"
                  type="url"
                  inputMode="url"
                  value={form.google_review_url}
                  onChange={e => setForm(f => ({ ...f, google_review_url: e.target.value }))}
                  placeholder="https://g.page/r/…/review"
                  className={inputCls}
                />
                <p className="mt-1.5 text-[11px] text-ink/60">
                  Tip: search your restaurant on Google Maps → Share → Write a review → copy link.
                </p>
              </div>
            </section>

            {/* Guest recovery */}
            <section className="glass-dark sheen relative overflow-hidden rounded-[2rem] p-5 text-white sm:p-6">
              <div className="absolute inset-0 bg-dots-light opacity-25" />
              <div
                className="absolute -right-16 -top-16 h-52 w-52 rounded-full opacity-70 blur-2xl"
                style={{ background: 'radial-gradient(circle, #c9f24d55, transparent 70%)' }}
              />
              <div className="relative">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime text-ink">
                  <KeyRound className="h-4 w-4" />
                </span>
                <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-white/60">
                  No account needed
                </p>
                <h2 className="mt-1 text-xl font-bold tracking-[-0.02em]">
                  Your <span className="serif-italic font-normal text-lime">recovery link.</span>
                </h2>
                <p className="mt-2 max-w-lg text-[12.5px] leading-relaxed text-white/60">
                  You&apos;re using guest mode — no signup, no password. Save this private link
                  somewhere safe (notes app, password manager). Opening it on another device or
                  after clearing cookies restores full access to your menus.
                </p>

                {recoveryKey ? (
                  <>
                    <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        readOnly
                        value={recoveryLink}
                        aria-label="Recovery link"
                        onFocus={e => e.currentTarget.select()}
                        className="h-11 w-full flex-1 rounded-full border border-white/15 bg-white/10 px-4 font-mono text-base text-white/85 outline-none focus:border-lime sm:text-[12px]"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={copyRecoveryLink}
                          className="btn-primary btn-sm flex-1 !h-11 !px-4 sm:flex-none"
                        >
                          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {copied ? 'Copied' : 'Copy link'}
                        </button>
                        <a
                          href={recoveryLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-outline btn-sm !h-11 !border-white/20 !bg-white/5 !px-4 !text-white hover:!bg-lime hover:!text-ink"
                          aria-label="Test recovery link"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                      <button
                        type="button"
                        onClick={rotateRecoveryLink}
                        disabled={rotatingKey}
                        className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-white/70 underline decoration-white/20 underline-offset-2 transition hover:text-lime disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3 w-3 ${rotatingKey ? 'animate-spin' : ''}`} />
                        {rotatingKey ? 'Replacing link…' : 'Replace recovery link'}
                      </button>
                      <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/60">
                        Keep it private
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="mt-4 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-[12.5px] leading-relaxed text-white/60">
                    {recoveryUnavailable
                      ? 'This restaurant is linked to an account — sign in to manage it on any device.'
                      : 'Recovery link unavailable for this restaurant.'}
                  </p>
                )}
              </div>
            </section>

            <div className="flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11.5px] text-ink/60">
                {savedAt ? 'All changes saved.' : 'Changes go live the moment you save.'}
              </p>
              <button type="submit" disabled={saving} className="btn-primary justify-center py-3.5 disabled:opacity-60 sm:min-w-[180px]">
                <Save className="h-4 w-4" />
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
