'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Logo from '@/components/Logo';

export default function AppHeader({
  slug,
  title,
  eyebrow,
  children,
}: {
  slug: string;
  title: string;
  eyebrow?: string;
  children?: React.ReactNode;
}) {
  const router = useRouter();

  return (
    <header className="sticky top-0 z-40 border-b border-ink/[0.06] bg-paper/75 backdrop-blur-xl">
      <div className="wrap flex h-16 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            onClick={() => router.push('/dashboard')}
            className="group flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ink/10 bg-white/60 transition hover:bg-ink hover:text-paper"
            aria-label="Back to dashboard"
          >
            <svg className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <Logo href="/dashboard" size="sm" className="hidden sm:inline-flex" />
          <span className="hidden sm:block h-5 w-px bg-ink/10" />
          <div className="min-w-0">
            {eyebrow && (
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted leading-none mb-1">{eyebrow}</p>
            )}
            <h1 className="truncate text-[15px] font-bold tracking-tight leading-none">{title}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {children}
          <Link
            href={`/m/${slug}`}
            target="_blank"
            className="btn-outline btn-sm hidden md:inline-flex"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            Live menu
          </Link>
          <Link href="/dashboard" className="btn-dark btn-sm">
            Dashboard
          </Link>
        </div>
      </div>
    </header>
  );
}
