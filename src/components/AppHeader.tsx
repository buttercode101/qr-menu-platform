'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Logo from '@/components/Logo';
import { ArrowLeft, ExternalLink } from 'lucide-react';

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
    <header className="sticky top-0 z-40 border-b border-ink/[0.06] bg-paper/80 backdrop-blur-xl">
      <div className="wrap flex h-16 items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <button
            onClick={() => router.push('/dashboard')}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/10 bg-white/60 transition hover:bg-ink hover:text-paper active:scale-95"
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="hidden sm:block">
            <Logo href="/dashboard" size="sm" />
          </span>
          <span className="hidden h-5 w-px bg-ink/10 sm:block" />
          <div className="min-w-0">
            {eyebrow && (
              <p className="mb-0.5 truncate font-mono text-[10px] uppercase leading-none tracking-[0.14em] text-muted">
                {eyebrow}
              </p>
            )}
            <h1 className="truncate text-[15px] font-bold leading-tight tracking-tight">{title}</h1>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {children}
          <Link
            href={`/m/${slug}`}
            target="_blank"
            aria-label="Open live menu"
            className="btn-outline !h-10 !min-h-10 !w-10 !px-0 md:!w-auto md:!px-4"
          >
            <ExternalLink className="h-4 w-4" />
            <span className="hidden md:inline">Live menu</span>
          </Link>
          <Link href="/dashboard" className="btn-dark btn-sm hidden !h-10 !min-h-10 !px-3.5 md:inline-flex">
            Dashboard
          </Link>
        </div>
      </div>
    </header>
  );
}
