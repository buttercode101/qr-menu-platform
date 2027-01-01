import Link from 'next/link';
import Logo from '@/components/Logo';
import { Check, Sparkles } from 'lucide-react';

export default function AuthShell({
  mode,
  children,
}: {
  mode: 'login' | 'signup';
  children: React.ReactNode;
}) {
  const isLogin = mode === 'login';
  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-paper px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-4 sm:pb-4 sm:pt-4">
      <div className="pointer-events-none absolute inset-0">
        <div className="orb orb-lime left-[-8%] top-[-10%] h-[420px] w-[420px] opacity-50" />
        <div className="orb orb-violet bottom-[-12%] right-[-8%] h-[460px] w-[460px] opacity-40" />
      </div>

      <div className="relative mx-auto grid min-h-[calc(100dvh-1.5rem)] max-w-[1200px] gap-3 sm:gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        {/* Left — dark editorial panel */}
        <section className="glass-dark sheen relative hidden flex-col justify-between overflow-hidden rounded-[2.6rem] p-10 lg:flex lg:p-12">
          <div className="absolute inset-0 bg-dots-light opacity-25" />
          <div
            className="absolute -right-24 -top-24 h-[380px] w-[380px] rounded-full opacity-70 blur-3xl"
            style={{ background: 'radial-gradient(circle, #c9f24d44, transparent 70%)' }}
          />
          <div
            className="absolute -bottom-28 -left-16 h-[380px] w-[380px] rounded-full opacity-60 blur-3xl"
            style={{ background: 'radial-gradient(circle, #6c5cff55, transparent 70%)' }}
          />

          <div className="relative flex items-center justify-between">
            <Logo href="/" className="[&_span]:!text-white" />
            <span className="chip border border-white/10 bg-white/[0.06] text-white/60 chip-mono">
              <span className="h-1.5 w-1.5 rounded-full bg-lime animate-pulse-dot" /> Free forever
            </span>
          </div>

          <div className="relative">
            <span className="chip chip-lime chip-mono">
              <Sparkles className="h-3 w-3" /> Optional account
            </span>
            <h1 className="mt-5 max-w-lg text-[clamp(2.8rem,4.6vw,4.4rem)] font-bold leading-[0.93] tracking-[-0.045em] text-white">
              {isLogin ? (
                <>
                  Welcome back,
                  <br />
                  <span className="serif-italic font-normal text-lime">chef.</span>
                </>
              ) : (
                <>
                  Pull up a
                  <br />
                  <span className="serif-italic font-normal text-lime">chair.</span>
                </>
              )}
            </h1>
            <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-white/60">
              {isLogin
                ? 'Sign in to sync your menus across devices. Totally optional — guest mode works forever.'
                : 'An account is just a sync button for your menus. It claims anything you built as a guest and keeps it safe across devices.'}
            </p>

            <ul className="mt-7 space-y-2.5">
              {[
                'Sync menus across phones, tablets, and computers',
                'Keep your restaurant when you switch browsers',
                'Still free. Still no credit card. Always.',
              ].map(item => (
                <li key={item} className="flex items-start gap-2.5 text-[13.5px] text-white/70">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lime text-ink">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* floating glass card */}
          <div className="relative flex items-center gap-3 rounded-[1.6rem] border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[30%] bg-lime text-ink">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-white">
                {isLogin ? 'Your menu missed you.' : 'Your menu is waiting.'}
              </p>
              <p className="text-[11.5px] text-white/60">
                {isLogin ? 'Pick up right where you left off.' : 'Create an account or skip straight to building.'}
              </p>
            </div>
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

          {children}

          <div className="mt-6 border-t border-ink/[0.07] pt-5 text-center">
            <Link
              href="/dashboard/onboarding"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-ink transition hover:bg-ink/5"
            >
              Skip the account — build my menu free <span aria-hidden="true">→</span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
