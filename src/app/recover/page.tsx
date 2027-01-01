'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import AuthShell from '@/components/AuthShell';
import { showSuccess } from '@/lib/toast';
import { KeyRound, ArrowRight, ShieldCheck } from 'lucide-react';

function RecoverInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialKey = searchParams.get('key') || '';
  const [key, setKey] = useState(initialKey);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [restored, setRestored] = useState<{ slug: string; name: string }[] | null>(null);

  async function restore(value: string) {
    const trimmed = value.trim();
    if (!trimmed) {
      setError('Paste the recovery link or key from your settings page.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      // Accept either the full recovery link or just the key.
      let rawKey = trimmed;
      try {
        const url = new URL(trimmed);
        const fromUrl = url.searchParams.get('key');
        if (fromUrl) rawKey = fromUrl;
      } catch {
        // not a URL — treat as a bare key
      }
      const res = await fetch('/api/auth/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: rawKey }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'That key didn’t work. Double-check and try again.');
        return;
      }
      setRestored(data.restaurants || []);
      showSuccess('Welcome back — your menus are restored.');
      setTimeout(() => {
        router.replace('/dashboard');
        router.refresh();
      }, 900);
    } catch {
      setError('Network error — please try again.');
    } finally {
      setTimeout(() => setLoading(false), 0);
    }
  }

  useEffect(() => {
    if (initialKey) {
      const t = setTimeout(() => restore(initialKey), 0);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthShell mode="signup">
      <div className="mb-7">
        <p className="eyebrow">
          <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Guest mode recovery
        </p>
        <h2 className="mt-3 text-3xl font-bold tracking-[-0.035em] sm:text-4xl">
          Welcome <span className="serif-italic font-normal">back.</span>
        </h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink/60">
          Paste the private recovery link from your settings page to bring your menus back on
          this device. No account, no password.
        </p>
      </div>

      {restored ? (
        <div className="rounded-2xl border border-lime/60 bg-lime/15 p-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-lime">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <p className="mt-3 font-bold">Access restored.</p>
          <p className="mt-1 text-[13px] leading-relaxed text-ink/60">
            {restored.length === 1
              ? `“${restored[0].name}” is back in your dashboard.`
              : `${restored.length} restaurants are back in your dashboard.`}{' '}
            Taking you there now…
          </p>
          <Link href="/dashboard" className="btn-primary btn-sm mt-4">
            Open dashboard <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <form
          onSubmit={e => {
            e.preventDefault();
            restore(key);
          }}
          className="space-y-4"
        >
          {error && (
            <div
              className="rounded-2xl border border-coral/30 bg-coral-soft px-4 py-3 text-sm text-[#b13217]"
              role="alert"
            >
              {error}
            </div>
          )}
          <div>
            <label htmlFor="recovery-key" className="label">
              Recovery link or key
            </label>
            <textarea
              id="recovery-key"
              value={key}
              onChange={e => setKey(e.target.value)}
              rows={3}
              spellCheck={false}
              autoComplete="off"
              placeholder="https://…/recover?key=…"
              className="input-field resize-none font-mono text-base leading-relaxed sm:text-[12.5px]"
              disabled={loading}
            />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full py-3.5 disabled:opacity-60">
            <KeyRound className="h-4 w-4" />
            {loading ? 'Restoring…' : 'Restore my menus'}
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-[12.5px] text-ink/60">
        Don&apos;t have a link yet?{' '}
        <Link href="/dashboard" className="font-semibold text-ink underline decoration-ink/20 underline-offset-2 hover:decoration-ink">
          Open your dashboard
        </Link>{' '}
        and save one from Settings.
      </p>
    </AuthShell>
  );
}

export default function RecoverPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-paper px-4 py-16">
          <div className="mx-auto max-w-md space-y-3">
            <div className="skeleton h-8 w-40 rounded-full" />
            <div className="skeleton h-12 w-full rounded-2xl" />
            <div className="skeleton h-32 w-full rounded-2xl" />
          </div>
        </div>
      }
    >
      <RecoverInner />
    </Suspense>
  );
}
