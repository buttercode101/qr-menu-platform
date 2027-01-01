'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Logo from '@/components/Logo';
import { showSuccess } from '@/lib/toast';
import { ArrowRight, ArrowUpRight, Check, Sparkles, UtensilsCrossed } from 'lucide-react';

export default function OnboardingPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/restaurants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, address, city, phone }),
      });

      if (response.ok) {
        const data = await response.json();
        showSuccess(`"${data.name}" is live. Let's build that menu.`);
        router.push(`/dashboard/menu/${data.slug}`);
      } else {
        const data = await response.json().catch(() => ({}));
        setError(data.error || 'Failed to create restaurant');
      }
    } catch {
      setError('Network error — please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-paper px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-4 sm:pb-4 sm:pt-4">
      <div className="pointer-events-none absolute inset-0">
        <div className="orb orb-lime right-[-10%] top-[-12%] h-[460px] w-[460px] opacity-50" />
        <div className="orb orb-violet bottom-[-14%] left-[-10%] h-[420px] w-[420px] opacity-40" />
      </div>

      <div className="relative mx-auto grid min-h-[calc(100dvh-1.5rem)] max-w-[1320px] grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[1.02fr_0.98fr]">
        {/* Left — brand panel (desktop only) */}
        <section className="glass-dark sheen relative hidden flex-col overflow-hidden rounded-[2.2rem] p-7 sm:p-10 lg:flex lg:rounded-[2.6rem] lg:p-12">
          <div className="absolute inset-0 bg-dots-light opacity-25" />
          <div
            className="absolute -left-24 top-1/3 h-80 w-80 rounded-full opacity-60 blur-3xl"
            style={{ background: 'radial-gradient(circle, #6c5cff66, transparent 70%)' }}
          />
          <div
            className="absolute -bottom-24 -right-16 h-96 w-96 rounded-full opacity-70 blur-3xl"
            style={{ background: 'radial-gradient(circle, #c9f24d44, transparent 70%)' }}
          />

          <div className="relative flex items-center justify-between">
            <Logo href="/" className="[&_span]:!text-white" />
            <span className="chip chip-lime chip-mono hidden sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-ink" /> Step 01 of 01
            </span>
          </div>

          <div className="relative my-auto py-8 lg:py-10">
            <span className="chip border border-white/10 bg-white/[0.06] text-white/70">
              <Sparkles className="h-3 w-3 text-lime" /> No account needed
            </span>
            <h1 className="mt-5 max-w-md text-[clamp(2.6rem,5.5vw,4.4rem)] font-bold leading-[0.93] tracking-[-0.045em] text-white">
              Let&apos;s get you
              <br />
              on the <span className="serif-italic font-normal text-lime">menu.</span>
            </h1>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-white/60">
              Just a restaurant name is required. Everything else is optional — you can polish it
              later. No signup, no card, no catch.
            </p>

            <ul className="mt-7 space-y-2.5">
              {['Answer two questions, tops', 'Free forever — all features included', 'Your menu is live the second you save'].map(item => (
                <li key={item} className="flex items-center gap-2.5 text-[13.5px] text-white/70">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lime text-ink">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* floating mock preview */}
          <div className="relative hidden lg:block">
            <div className="glass-dark flex items-center gap-3 rounded-2xl border border-white/10 p-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[30%] bg-lime text-ink">
                <UtensilsCrossed className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-white">Truffle Smash Burger</p>
                <p className="text-[11px] text-white/60">Main menu · Featured</p>
              </div>
              <span className="rounded-full bg-lime px-3 py-1.5 text-[12px] font-bold text-ink">$14.50</span>
            </div>
            <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-white/60">
              A little taste of what you&apos;re about to build
            </p>
          </div>
        </section>

        {/* Right — form */}
        <section className="card relative flex flex-col justify-center rounded-[2rem] p-5 sm:rounded-[2.2rem] sm:p-10 lg:rounded-[2.6rem] lg:p-12">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Logo size="sm" />
            <Link
              href="/"
              className="inline-flex h-9 items-center rounded-full px-3 text-xs font-medium text-ink/60 transition hover:bg-ink/5 hover:text-ink"
            >
              ← Home
            </Link>
          </div>
          <div className="mb-7">
            <p className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Restaurant profile
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-[-0.035em] sm:text-4xl">
              The basics, <span className="serif-italic font-normal">please.</span>
            </h2>
            <p className="mt-2 text-sm text-ink/60">
              Only the name is required. We&apos;ll remember this browser — no login needed.
            </p>
            <p className="mt-3 flex items-start gap-2 rounded-2xl bg-lime/25 px-3 py-2 text-[12.5px] leading-snug text-ink/70 lg:hidden">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={3} />
              Free forever. No account, no card — your menu is live the second you save.
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-2xl border border-coral/30 bg-coral-soft px-4 py-3 text-sm text-[#b13217]" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="restaurant-name" className="label">
                Restaurant name <span className="text-coral">*</span>
              </label>
              <input
                id="restaurant-name"
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                required
                autoComplete="organization"
                placeholder="e.g., Mario's Pizzeria"
                className="input-field !py-3.5"
              />
            </div>

            <div>
              <label htmlFor="restaurant-desc" className="label">
                Description <span className="normal-case tracking-normal text-ink/60">(optional)</span>
              </label>
              <textarea
                id="restaurant-desc"
                value={description}
                onChange={e => setDescription(e.target.value)}
                rows={3}
                placeholder="Authentic Italian cuisine in the heart of the city"
                className="input-field resize-none"
              />
            </div>

            <div>
              <label htmlFor="restaurant-address" className="label">
                Address <span className="normal-case tracking-normal text-ink/60">(optional)</span>
              </label>
              <input
                id="restaurant-address"
                type="text"
                value={address}
                onChange={e => setAddress(e.target.value)}
                placeholder="123 Main Street"
                className="input-field"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="restaurant-city" className="label">
                  City <span className="normal-case tracking-normal text-ink/60">(optional)</span>
                </label>
                <input
                  id="restaurant-city"
                  type="text"
                  value={city}
                  onChange={e => setCity(e.target.value)}
                  placeholder="New York"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="restaurant-phone" className="label">
                  Phone <span className="normal-case tracking-normal text-ink/60">(optional)</span>
                </label>
                <input
                  id="restaurant-phone"
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="(555) 123-4567"
                  className="input-field"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !name.trim()}
              className="btn-primary w-full !py-4 !text-[15px] disabled:opacity-50"
            >
              {loading ? (
                <>
                  <svg className="h-4 w-4 animate-spin-slow" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                  </svg>
                  Setting things up…
                </>
              ) : (
                <>
                  Create my free menu <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
            <p className="text-center text-xs leading-relaxed text-ink/60">
              By continuing you agree to absolutely nothing — it&apos;s free and there&apos;s no
              account to create.
            </p>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-ink/[0.07] pt-4 text-[12.5px]">
            <Link href="/dashboard" className="inline-flex min-h-10 items-center gap-1 font-medium text-ink/60 transition hover:text-ink">
              ← Back to dashboard
            </Link>
            <Link href="/login" className="inline-flex min-h-10 items-center gap-1 font-semibold text-ink transition hover:underline">
              Already have an account? <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
