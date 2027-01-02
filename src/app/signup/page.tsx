'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { showSuccess } from '@/lib/toast';
import Link from 'next/link';
import AuthShell from '@/components/AuthShell';
import { ArrowRight } from 'lucide-react';

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name: name.trim() || 'Restaurant Owner' }),
      });

      if (response.ok) {
        showSuccess('Welcome aboard! Your restaurant is ready to roll.');
        router.replace('/dashboard');
        router.refresh();
      } else {
        const data = await response.json().catch(() => ({}));
        setError(data.error || 'Signup failed');
      }
    } catch {
      setError('Network error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell mode="signup">
      <div className="mb-7">
        <p className="eyebrow">
          <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Optional account
        </p>
        <h2 className="mt-3 text-3xl font-bold tracking-[-0.035em] sm:text-4xl">
          Get started, <span className="serif-italic font-normal">free.</span>
        </h2>
        <p className="mt-2 text-sm text-ink/60">
          Accounts are optional — they just sync your menu across devices.
        </p>
      </div>

      {error && (
        <div className="mb-5 rounded-2xl border border-coral/30 bg-coral-soft px-4 py-3 text-sm text-[#b13217]" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="name" className="label">
            Your name <span className="normal-case tracking-normal text-ink/60">(optional)</span>
          </label>
          <input
            id="name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={e => setName(e.target.value)}
            className="input-field !py-3.5"
            placeholder="Alex Chef"
            disabled={loading}
          />
        </div>

        <div>
          <label htmlFor="email" className="label">Email</label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="input-field !py-3.5"
            placeholder="you@restaurant.com"
            disabled={loading}
          />
        </div>

        <div>
          <label htmlFor="password" className="label">Password</label>
          <input
            id="password"
            type="password"
            required
            autoComplete="new-password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="input-field !py-3.5"
            placeholder="At least 8 characters"
            minLength={8}
            aria-describedby="password-hint"
            disabled={loading}
          />
          <p id="password-hint" className="mt-1.5 text-[11.5px] text-ink/60">
            At least 8 characters, including a letter and a number.
          </p>
        </div>

        <button type="submit" disabled={loading} className="btn-primary w-full !py-4 !text-[15px] disabled:opacity-50">
          {loading ? (
            <>
              <svg className="h-4 w-4 animate-spin-slow" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
              Creating your account…
            </>
          ) : (
            <>
              Create free account <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink/60">
        Already have an account?{' '}
        <Link href="/login" className="font-semibold text-ink underline decoration-lime decoration-2 underline-offset-4 hover:decoration-ink">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
