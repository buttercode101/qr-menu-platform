import Link from 'next/link';

export function LogoMark({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[30%] ${className}`}
      style={{
        width: size,
        height: size,
        background: 'linear-gradient(150deg, #2b2b31 0%, #0b0b0c 55%, #19191d 100%)',
        boxShadow:
          'inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -2px 4px rgba(0,0,0,0.6), 0 6px 16px -6px rgba(11,11,12,0.5)',
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" width={size * 0.74} height={size * 0.74} fill="none">
        <defs>
          <linearGradient id="lm-lime" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e2ff7a" />
            <stop offset="100%" stopColor="#b6e637" />
          </linearGradient>
          <radialGradient id="lm-gloss" cx="50%" cy="0%" r="75%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* finder squares */}
        <rect x="4" y="4" width="13" height="13" rx="3.5" stroke="url(#lm-lime)" strokeWidth="2.6" />
        <rect x="9" y="9" width="3.4" height="3.4" rx="1" fill="url(#lm-lime)" />
        <rect x="23" y="4" width="13" height="13" rx="3.5" stroke="url(#lm-lime)" strokeWidth="2.6" />
        <rect x="28" y="9" width="3.4" height="3.4" rx="1" fill="url(#lm-lime)" />
        <rect x="4" y="23" width="13" height="13" rx="3.5" stroke="url(#lm-lime)" strokeWidth="2.6" />
        <rect x="9" y="28" width="3.4" height="3.4" rx="1" fill="url(#lm-lime)" />
        {/* data dots */}
        <rect x="23" y="23" width="4" height="4" rx="1.2" fill="#8b7dff" />
        <rect x="30" y="23" width="6" height="6" rx="2" fill="url(#lm-lime)" />
        <rect x="23" y="31" width="7" height="3.4" rx="1.2" fill="url(#lm-lime)" />
        <circle cx="35" cy="35" r="2" fill="#ff6a4a" />
        {/* gloss */}
        <rect x="0" y="0" width="40" height="22" fill="url(#lm-gloss)" />
      </svg>
    </span>
  );
}

export default function Logo({
  href = '/',
  size = 'md',
  className = '',
}: {
  href?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const dims = size === 'sm' ? { mark: 28, text: 'text-[17px]' } : size === 'lg' ? { mark: 44, text: 'text-2xl' } : { mark: 34, text: 'text-xl' };
  return (
    <Link href={href} className={`inline-flex items-center gap-2.5 group ${className}`}>
      <LogoMark size={dims.mark} className="transition-transform duration-500 group-hover:rotate-[-8deg] group-hover:scale-105" />
      <span className={`${dims.text} font-bold tracking-[-0.04em] leading-none`}>
        QR<span className="serif-italic font-normal">Menu</span>
      </span>
    </Link>
  );
}
