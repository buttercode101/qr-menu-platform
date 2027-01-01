import Link from 'next/link';
import QRCode from 'qrcode';
import Logo, { LogoMark } from '@/components/Logo';
import Reveal from '@/components/Reveal';
import {
  Clock,
  ShieldCheck,
  FileText,
  Globe,
  KeyRound,
  Printer,
  Volume2,
  Star,
  Settings,
  StickyNote,
  BellRing,
  ReceiptText,
  Palette,
  LayoutTemplate,
  Image as ImageIcon,
  Upload,
} from 'lucide-react';
import { MENU_TEMPLATES, DISH_PHOTOS } from '@/lib/templates';

const APP_URL = 'https://qr-menu-platform-beta.vercel.app';

const MODES = [
  { name: 'Table', tag: 'Dine-in', desc: 'One code per table. Orders land with the table number attached.', glow: '#c9f24d', icon: 'table' },
  { name: 'Unified', tag: 'All-purpose', desc: 'A single code for windows, flyers, and your front door.', glow: '#6c5cff', icon: 'globe' },
  { name: 'Hotel / Room', tag: 'Room service', desc: 'Room-aware menus for hotels, resorts, and rentals.', glow: '#56c8f5', icon: 'bed' },
  { name: 'Tablet / Kiosk', tag: 'Self-serve', desc: 'A kiosk-friendly ordering flow for counters and tablets.', glow: '#ff6a4a', icon: 'tablet' },
  { name: 'Self-Select', tag: 'Pick & pay', desc: 'Guests build their order at their own pace, then send it.', glow: '#f0b93a', icon: 'hand' },
  { name: 'Display Only', tag: 'View menu', desc: 'A beautiful digital menu with ordering switched off.', glow: '#e768c8', icon: 'eye' },
];

const FAQS = [
  {
    q: 'Is it actually free?',
    a: 'Yes. Unlimited menu items, all six QR modes, online ordering, allergen labels, and multilingual menus are free forever. No credit card, no trial timer, no "gotcha" paywall.',
  },
  {
    q: 'Do I need to create an account?',
    a: 'No. We removed forced signup on purpose. Create your restaurant and start building immediately. Your browser is remembered via a secure cookie. If you want to sync across devices, you can create an optional account later and it will claim your restaurant.',
  },
  {
    q: 'How do QR codes work for customers?',
    a: 'Print or display the QR code anywhere. A guest scans it with their phone camera and your menu opens instantly in the browser. No app download, no login for them either.',
  },
  {
    q: 'Can customers order and pay through the menu?',
    a: 'Customers can add items to a cart and place a dine-in, pickup, or delivery order. Orders appear in your dashboard as Pending, then you accept, prepare, and complete them.',
  },
  {
    q: 'What can I put on my menu?',
    a: 'Unlimited categories and items with prices, descriptions, dish photos, allergen labels, dietary tags, availability toggles, and featured picks — plus six art-directed menu themes and four starter menu templates. You can also import an existing menu from a PDF or pasted text.',
  },
  {
    q: 'Where is my data stored?',
    a: 'Your menu data lives in a SQLite database persisted to private cloud storage. Guest access is scoped by an HTTP-only cookie, so only you can see your dashboard.',
  },
];

function FeatureIcon({ name }: { name: string }) {
  const cls = 'h-6 w-6';
  const common = { fill: 'none', viewBox: '0 0 24 24', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    case 'table':
      return (
        <svg className={cls} {...common}>
          <path d="M4 7h16M6 7l-1 5M18 7l1 5M8 12v7M16 12v7" />
          <path d="M12 4v3" />
        </svg>
      );
    case 'globe':
      return (
        <svg className={cls} {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
        </svg>
      );
    case 'bed':
      return (
        <svg className={cls} {...common}>
          <path d="M3 18v-7a2 2 0 012-2h14a2 2 0 012 2v7M3 15h18M6 9V7a1 1 0 011-1h4a1 1 0 011 1v2M13 9V7a1 1 0 011-1h4a1 1 0 011 1v2" />
        </svg>
      );
    case 'tablet':
      return (
        <svg className={cls} {...common}>
          <rect x="5" y="3" width="14" height="18" rx="2.5" />
          <path d="M11 18h2" />
        </svg>
      );
    case 'hand':
      return (
        <svg className={cls} {...common}>
          <path d="M9 11V5.5a1.5 1.5 0 013 0V10m0 0V4.5a1.5 1.5 0 013 0V10m0 0V6a1.5 1.5 0 013 0v7.5a7 7 0 01-7 7h-.6a6 6 0 01-4.8-2.4L5 15.4a1.6 1.6 0 012.4-2.1L9 14.6V11z" />
        </svg>
      );
    case 'store':
      return (
        <svg className={cls} {...common}>
          <path d="M4 10v9a1 1 0 001 1h14a1 1 0 001-1v-9M3 10l2-6h14l2 6a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0z" />
          <path d="M9 20v-5h6v5" />
        </svg>
      );
    case 'menu':
      return (
        <svg className={cls} {...common}>
          <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
        </svg>
      );
    case 'qr':
      return (
        <svg className={cls} {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <path d="M14 14h3v3h-3zM20 14h1M14 20h3M20 18v3" />
        </svg>
      );
    default:
      return (
        <svg className={cls} {...common}>
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
  }
}

function ModeIconTile({ icon, glow, size = 56 }: { icon: string; glow: string; size?: number }) {
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[30%] text-white"
      style={{
        width: size,
        height: size,
        background: 'linear-gradient(150deg, #2e2e35 0%, #101012 60%, #1c1c21 100%)',
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -2px 5px rgba(0,0,0,0.6), 0 14px 28px -12px ${glow}cc`,
      }}
    >
      <span
        className="absolute inset-0"
        style={{ background: `radial-gradient(90% 70% at 50% 115%, ${glow}66, transparent 70%)` }}
      />
      <span
        className="absolute left-[12%] right-[12%] top-[6%] h-[36%] rounded-full opacity-60"
        style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.35), transparent)' }}
      />
      <span className="relative" style={{ color: glow, filter: `drop-shadow(0 0 10px ${glow}aa)` }}>
        <FeatureIcon name={icon} />
      </span>
    </span>
  );
}

const EXTRAS = [
  { icon: Clock, title: 'Live order tracking', body: 'Guests watch their ticket move from received to in-the-kitchen to ready — and reorder in one tap.', accent: 'bg-lime text-ink' },
  { icon: ShieldCheck, title: 'Allergen-aware filters', body: 'Guests hide dishes with nuts, dairy or gluten, and filter by vegan, vegetarian or gluten-free.', accent: 'bg-coral text-white' },
  { icon: FileText, title: 'Paste-to-import menu', body: 'Copy a menu from a doc or website, paste it in, and watch categories and dishes appear.', accent: 'bg-violet text-white' },
  { icon: Globe, title: '12 languages + RTL', body: 'The whole guest experience translates in one tap — including right-to-left Arabic and per-dish translations.', accent: 'bg-sky text-ink' },
  { icon: KeyRound, title: 'Guest recovery link', body: 'No account needed — yet one private link restores every menu on any device or after clearing cookies.', accent: 'bg-lime text-ink' },
  { icon: Printer, title: 'Print-ready posters', body: 'Table tents, posters and a Google-review QR laid out two-per-page — ready for the printer.', accent: 'bg-ink text-lime' },
  { icon: Volume2, title: 'Live order chimes & insights', body: 'New tickets chime and pop up instantly, with revenue trends, top dishes and your busiest hour.', accent: 'bg-violet text-white' },
  { icon: Star, title: 'Google review booster', body: 'One-tap review prompts live on your menu and appear the moment an order is completed.', accent: 'bg-amber-300 text-ink' },
  { icon: Settings, title: 'Pause orders. Keep browsing.', body: 'Flip ordering off between services in one tap — guests can still browse your menu.', accent: 'bg-coral text-white' },
  { icon: StickyNote, title: 'Dish sheets with notes', body: 'Tap any dish for photos, the full story, allergens, quantity and a note for the kitchen before adding.', accent: 'bg-sky text-ink' },
  { icon: BellRing, title: 'Call waiter & request bill', body: 'Guests tap once at the table — the request lands at the top of your kitchen feed with a chime.', accent: 'bg-coral text-white' },
  { icon: ReceiptText, title: 'Printable kitchen tickets', body: 'Print a crisp 80mm ticket for any order — items, notes, table and total — right from the order card.', accent: 'bg-lime text-ink' },
  { icon: FileText, title: 'Upload a PDF menu', body: 'Drop in your printed menu as a PDF. We read every page on-device, pull out dishes and prices, and let you polish before importing.', accent: 'bg-sky text-ink' },
  { icon: LayoutTemplate, title: 'Starter menu templates', body: 'Café, pizzeria, bistro and izakaya skeletons with categories, descriptions, allergens and photos — one tap to add.', accent: 'bg-violet text-white' },
  { icon: Palette, title: 'Six art-directed designs', body: 'Liquid Glass, Bistro Paper, Midnight Supper, Riviera, Sakura and Gallery Mono — switch your whole menu look in one tap.', accent: 'bg-coral text-white' },
  { icon: ImageIcon, title: 'Dish photo studio', body: 'Upload your own food photos or pick from a built-in library of eight editorial dish shots — every dish gets its moment.', accent: 'bg-lime text-ink' },
];

const MARQUEE_ITEMS = [
  'Unlimited menu items',
  'No signup',
  '6 QR modes',
  'Allergen labels',
  'Online ordering',
  '12 languages · RTL ready',
  'Free forever',
  'No credit card',
  'PDF menu import',
  '6 design themes',
  'Dish photo studio',
];

export default async function Home() {
  const demoQr = await QRCode.toDataURL(`${APP_URL}/dashboard/onboarding`, {
    width: 360,
    margin: 1,
    color: { dark: '#0b0b0c', light: '#ffffff' },
  });

  return (
    <div className="relative overflow-x-clip bg-paper text-ink">
      {/* ============ NAV ============ */}
      <header className="fixed inset-x-0 top-3 z-50 px-3 sm:top-5 sm:px-6">
        <nav className="glass-bar mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 rounded-full pl-4 pr-2 sm:pl-5">
          <Logo size="sm" />
          <div className="hidden items-center gap-1 md:flex">
            {[
              ['Features', '#features'],
              ['Designs', '#designs'],
              ['QR modes', '#modes'],
              ['Pricing', '#pricing'],
              ['FAQ', '#faq'],
            ].map(([label, href]) => (
              <a
                key={href}
                href={href}
                className="rounded-full px-3.5 py-2 text-[13px] font-medium text-ink/70 transition hover:bg-ink/5 hover:text-ink"
              >
                {label}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <Link href="/login" className="hidden rounded-full px-3 py-2 text-[13px] font-medium text-ink/70 transition hover:text-ink sm:inline-flex">
              Sign in
            </Link>
            <Link href="/dashboard/onboarding" className="btn-primary btn-sm">
              Build my menu
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </nav>
      </header>

      {/* ============ HERO ============ */}
      <section className="relative pt-32 pb-10 sm:pt-40 sm:pb-16">
        <div className="pointer-events-none absolute inset-0 -z-0 overflow-hidden">
          <div className="orb orb-lime left-[-10%] top-[8%] h-[420px] w-[420px] opacity-70 animate-drift" />
          <div className="orb orb-violet right-[-8%] top-[2%] h-[460px] w-[460px] opacity-50 animate-drift [animation-delay:-6s]" />
          <div className="orb orb-coral right-[22%] top-[52%] h-[300px] w-[300px] opacity-40 animate-drift [animation-delay:-11s]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,transparent_20%,var(--color-paper)_78%)]" />
        </div>

        <div className="wrap relative grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8">
          {/* Left copy */}
          <div className="relative z-10">
            <Reveal>
              <span className="chip chip-glass chip-mono mb-6">
                <span className="h-1.5 w-1.5 rounded-full bg-lime animate-pulse-dot ring-2 ring-lime/40" />
                Free forever · No signup · No card
              </span>
            </Reveal>

            <Reveal delay={80}>
              <h1 className="display-xl text-[clamp(3.6rem,10vw,7rem)]">
                Scan.
                <br />
                Salivate.
                <br />
                <span className="relative inline-block">
                  <span className="serif-italic pr-2">Order.</span>
                  <svg
                    className="absolute -bottom-2 left-0 w-full text-lime"
                    viewBox="0 0 300 24"
                    fill="none"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path d="M4 17C60 6 158 5 296 12" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
                  </svg>
                </span>
              </h1>
            </Reveal>

            <Reveal delay={160}>
              <p className="mt-7 max-w-lg text-[1.05rem] leading-relaxed text-ink/65 sm:text-lg">
                The free QR code menu &amp; ordering platform for restaurants that refuse to look
                mid. Unlimited dishes, six QR modes, allergen labels, 12 languages —{' '}
                <span className="font-semibold text-ink">and not a single forced signup.</span>
              </p>
            </Reveal>

            <Reveal delay={240}>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link href="/dashboard/onboarding" className="btn-primary btn-lg justify-center">
                  Build my menu — free
                  <span aria-hidden="true">→</span>
                </Link>
                <Link href="#modes" className="btn-outline btn-lg justify-center">
                  Explore QR modes
                </Link>
              </div>
              <p className="mt-4 flex items-center gap-2 text-[13px] text-ink/60">
                <svg className="h-3.5 w-3.5 text-ink/70" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                Live in about 60 seconds. We only ask for a restaurant name.
              </p>
            </Reveal>
          </div>

          {/* Right visual composition */}
          <div className="relative z-10 mx-auto w-full max-w-[520px] lg:mx-0">
            <Reveal delay={150}>
              <div className="relative h-[440px] sm:h-[560px]">
                {/* glow beneath */}
                <div className="absolute left-1/2 top-1/2 h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime/50 blur-[90px] sm:h-[340px] sm:w-[340px]" />

                {/* dark glass backplate */}
                <div className="glass-dark sheen absolute left-1/2 top-1/2 h-[390px] w-[300px] -translate-x-1/2 -translate-y-1/2 -rotate-6 rounded-[2.6rem] sm:h-[480px] sm:w-[360px] sm:rounded-[3rem]">
                  <div className="absolute inset-0 rounded-[3rem] bg-dots-light opacity-40" />
                  <div
                    className="absolute -right-10 -top-10 h-44 w-44 rounded-full opacity-70"
                    style={{ background: 'radial-gradient(circle, #6c5cff88, transparent 70%)' }}
                  />
                  <div
                    className="absolute -bottom-12 -left-8 h-48 w-48 rounded-full opacity-60"
                    style={{ background: 'radial-gradient(circle, #c9f24d66, transparent 70%)' }}
                  />
                </div>

                {/* phone menu mock */}
                <div className="animate-float-slow absolute left-1/2 top-1/2 w-[230px] -translate-x-[58%] -translate-y-[52%] rotate-[2deg] sm:w-[268px]">
                  <div className="glass-dark overflow-hidden rounded-[2.2rem] p-2.5 shadow-2xl">
                    <div className="overflow-hidden rounded-[1.8rem] bg-[#f6f4ee] text-ink">
                      {/* status / header */}
                      <div className="flex items-center justify-between px-4 pt-4 pb-3">
                        <div className="flex items-center gap-2">
                          <LogoMark size={22} />
                          <div>
                            <p className="text-[11px] font-bold leading-none tracking-tight">Luna&apos;s Kitchen</p>
                            <p className="mt-0.5 font-mono text-[7px] uppercase tracking-[0.14em] text-ink/60">Table 12 · Dine-in</p>
                          </div>
                        </div>
                        <span className="flex h-7 items-center gap-1 rounded-full bg-ink px-2.5 text-[9px] font-semibold text-lime">
                          Cart <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-lime text-[8px] font-bold text-ink">2</span>
                        </span>
                      </div>

                      {/* featured dish */}
                      <div className="mx-3 rounded-[1.2rem] bg-ink p-3 text-paper">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="rounded-full bg-lime px-2 py-0.5 font-mono text-[7px] font-semibold uppercase tracking-[0.12em] text-ink">
                              Chef&apos;s pick
                            </span>
                            <p className="mt-2 text-[15px] font-bold leading-tight tracking-tight">
                              Truffle Smash
                              <br />
                              Burger
                            </p>
                            <p className="mt-1 text-[9px] leading-snug text-paper/55">
                              Double patty · aged cheddar · truffle aioli
                            </p>
                          </div>
                          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(150deg,#f6d78a,#e08a3c_55%,#7a3d18)] font-serif text-[1.9rem] italic leading-none text-white/95 shadow-inner">
                            T
                          </span>
                        </div>
                        <div className="mt-3 flex items-center justify-between">
                          <span className="text-[15px] font-bold text-lime">$14.50</span>
                          <span className="rounded-full bg-lime px-3 py-1 text-[10px] font-bold text-ink">+ Add</span>
                        </div>
                      </div>

                      {/* item list */}
                      <div className="space-y-2 px-3 py-3">
                        {[
                          ['C', 'Charred Broccolini', '$9.00', 'linear-gradient(150deg,#d9f99d,#84cc16 55%,#3f6212)'],
                          ['M', 'Miso Glazed Salmon', '$22.00', 'linear-gradient(150deg,#fecdd3,#fb7185 55%,#9f1239)'],
                          ['Y', 'Yuzu Spritz', '$7.00', 'linear-gradient(150deg,#fde68a,#f59e0b 55%,#92400e)'],
                        ].map(([letter, name, price, bg]) => (
                          <div key={name} className="flex items-center gap-2.5 rounded-2xl bg-white/80 px-2.5 py-2 shadow-[0_1px_0_rgba(11,11,12,0.04)]">
                            <span
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-serif text-lg italic leading-none text-white/95 shadow-inner"
                              style={{ background: bg }}
                            >
                              {letter}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[11px] font-semibold leading-tight">{name}</p>
                              <p className="text-[9px] text-ink/60">Add a note</p>
                            </div>
                            <span className="text-[11px] font-bold">{price}</span>
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-lime text-[14px] font-bold leading-none">+</span>
                          </div>
                        ))}
                      </div>

                      {/* bottom bar */}
                      <div className="mx-3 mb-3 flex items-center justify-between rounded-full bg-lime px-3.5 py-2.5 text-[11px] font-bold text-ink shadow-[0_8px_20px_-8px_rgba(160,205,30,0.9)]">
                        <span>View order · 2 items</span>
                        <span>$36.50 →</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* floating QR glass card */}
                <div className="glass animate-float absolute right-0 top-4 rotate-[5deg] rounded-[1.4rem] p-2.5 sm:right-[-6px] sm:top-10 sm:rounded-[1.6rem] sm:p-3">
                  <div className="rounded-2xl bg-white p-1.5 shadow-inner sm:p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={demoQr} alt="Sample QR code linking to the menu builder" width={112} height={112} className="h-[84px] w-[84px] rounded-lg sm:h-[112px] sm:w-[112px]" />
                  </div>
                  <p className="mt-2 text-center font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-ink/60">
                    Scan → eat
                  </p>
                  <span className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-lime text-ink shadow-md">
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                      <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" />
                    </svg>
                  </span>
                </div>

                {/* floating stickers */}
                <span className="chip chip-ink chip-mono animate-float absolute -left-1 top-[10%] rotate-[-7deg] px-3 py-1.5 text-[10px] shadow-xl [animation-delay:-2s] sm:left-[-14px] sm:top-[12%]">
                  ✓ No signup
                </span>
                <span className="glass animate-float absolute bottom-[7%] left-0 flex rotate-[-4deg] items-center gap-2 rounded-full px-3 py-2 text-[11px] font-semibold [animation-delay:-4s] sm:bottom-[9%] sm:left-[-18px] sm:px-3.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet text-[11px] text-white">6</span>
                  QR modes included
                </span>
                <span className="glass animate-float absolute bottom-[19%] right-0 flex rotate-[6deg] items-center gap-1.5 rounded-full px-3 py-2 text-[11px] font-semibold [animation-delay:-1s] sm:bottom-[20%] sm:right-[-12px]">
                  <span className="text-amber-500">★★★★★</span> 4.9
                </span>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ============ MARQUEE ============ */}
      <section className="relative z-20 my-4 -mx-2 rotate-[-1.4deg] border-y border-ink bg-lime py-3.5 sm:my-8">
        <div className="marquee">
          {[0, 1].map(i => (
            <div key={i} className="marquee-track" aria-hidden={i === 1}>
              {MARQUEE_ITEMS.map(item => (
                <span key={`${i}-${item}`} className="flex items-center gap-6 pr-6 text-[13px] font-bold uppercase tracking-[0.06em] sm:text-[15px]">
                  {item}
                  <span className="h-2 w-2 rotate-45 bg-ink" aria-hidden="true" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* ============ STATS ============ */}
      <section className="wrap py-10 sm:py-14">
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 sm:gap-4">
          {[
            ['$0', 'forever. Not a trial.'],
            ['6', 'QR modes, every one free'],
            ['12', 'languages · RTL ready'],
            ['0', 'accounts required'],
          ].map(([value, label], i) => (
            <Reveal key={label} delay={i * 70}>
              <div className="border-l-2 border-ink/15 pl-4">
                <p className="display-xl text-4xl sm:text-5xl">
                  {value === '$0' ? (
                    <>
                      <span className="serif-italic">$</span>0
                    </>
                  ) : (
                    value
                  )}
                </p>
                <p className="mt-1.5 text-[13px] leading-snug text-ink/60">{label}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ============ FEATURES BENTO ============ */}
      <section id="features" className="relative scroll-mt-24 py-16 sm:py-24">
        <div className="wrap">
          <Reveal>
            <div className="mb-10 flex flex-col gap-5 sm:mb-14 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <span className="eyebrow">
                  <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Everything included
                </span>
                <h2 className="display-xl mt-4 text-[clamp(2.4rem,5.5vw,4rem)]">
                  The whole menu.
                  <br />
                  <span className="serif-italic">Minus</span> the nonsense.
                </h2>
              </div>
              <p className="max-w-xs text-[15px] leading-relaxed text-ink/60">
                No premium tier hiding the good stuff. No watermarks. No “upgrade to unlock ordering.”
                Just the tools a real restaurant needs.
              </p>
            </div>
          </Reveal>

          <div className="grid grid-cols-12 gap-4 sm:gap-5">
            {/* A — dark ordering card */}
            <Reveal className="col-span-12 lg:col-span-5" delay={0}>
              <div className="glass-dark sheen card-hover relative flex h-full min-h-[360px] flex-col justify-between overflow-hidden rounded-[2rem] p-7 sm:p-8">
                <div className="absolute inset-0 bg-dots-light opacity-30" />
                <div
                  className="absolute -right-16 -top-16 h-56 w-56 rounded-full opacity-70"
                  style={{ background: 'radial-gradient(circle, #c9f24d55, transparent 70%)' }}
                />
                <div className="relative">
                  <span className="chip chip-lime chip-mono">Online ordering</span>
                  <h3 className="mt-5 max-w-xs text-[1.8rem] font-bold leading-[1.02] tracking-[-0.03em] sm:text-[2.1rem]">
                    From QR scan to <span className="serif-italic font-normal text-lime">kitchen ticket</span> in one tap.
                  </h3>
                </div>
                <div className="relative mt-8 space-y-2.5">
                  {[
                    ['#1042', '2× Truffle Smash Burger', 'Preparing', 'bg-amber-300/90 text-ink'],
                    ['#1041', 'Miso Salmon · Yuzu Spritz', 'Served', 'bg-lime text-ink'],
                    ['#1040', 'Charred Broccolini', 'Served', 'bg-white/15 text-white/80'],
                  ].map(([num, item, status, cls]) => (
                    <div key={num} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 backdrop-blur-md transition hover:bg-white/[0.11]">
                      <span className="font-mono text-[11px] text-white/60">{num}</span>
                      <span className="flex-1 truncate text-[13px] font-medium">{item}</span>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${cls}`}>{status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>

            {/* B — lime 6 QR modes */}
            <Reveal className="col-span-12 sm:col-span-5 lg:col-span-3" delay={70}>
              <div className="card-hover relative flex h-full min-h-[360px] flex-col justify-between overflow-hidden rounded-[2rem] bg-lime p-7 text-ink shadow-[0_24px_60px_-28px_rgba(160,205,30,0.9)] ring-1 ring-ink/90">
                <div className="absolute inset-0 bg-dots opacity-[0.18]" />
                <div className="relative">
                  <span className="chip bg-ink text-lime chip-mono">QR codes</span>
                  <p className="mt-5 text-[4.5rem] font-bold leading-none tracking-[-0.05em]">6</p>
                  <p className="mt-1 text-lg font-bold leading-tight tracking-tight">modes, zero extra cost.</p>
                </div>
                <ul className="relative mt-6 space-y-2 text-[13px] font-semibold">
                  {['Table', 'Unified', 'Hotel / Room', 'Tablet / Kiosk', 'Self-Select', 'Display Only'].map((m, i) => (
                    <li key={m} className="flex items-center gap-2 border-b border-ink/15 pb-1.5 last:border-0">
                      <span className="font-mono text-[10px] opacity-50">0{i + 1}</span>
                      {m}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>

            {/* C — allergens */}
            <Reveal className="col-span-12 sm:col-span-7 lg:col-span-4" delay={140}>
              <div className="card card-hover relative flex h-full min-h-[360px] flex-col justify-between p-7">
                <div>
                  <span className="chip chip-coral chip-mono">Allergens &amp; dietary</span>
                  <h3 className="mt-5 text-[1.6rem] font-bold leading-[1.05] tracking-[-0.03em]">
                    Keep every guest <span className="serif-italic font-normal">safe</span> and fed.
                  </h3>
                  <p className="mt-3 max-w-xs text-sm leading-relaxed text-ink/60">
                    Flag allergens and dietary tags on every dish. Guests can filter the menu to
                    avoid exactly what they can&apos;t eat.
                  </p>
                </div>
                <div className="mt-8 flex flex-wrap gap-2">
                  {[
                    ['Gluten', 'bg-coral-soft text-[#b13217]'],
                    ['Dairy', 'bg-amber-100 text-amber-800'],
                    ['Nuts', 'bg-orange-100 text-orange-800'],
                    ['Shellfish', 'bg-rose-100 text-rose-800'],
                    ['Vegan', 'bg-lime text-ink'],
                    ['Gluten-free', 'bg-emerald-100 text-emerald-800'],
                    ['Spicy', 'bg-coral text-white'],
                    ['Contains egg', 'bg-yellow-100 text-yellow-800'],
                  ].map(([label, cls]) => (
                    <span key={label} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${cls}`}>
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            </Reveal>

            {/* D — languages */}
            <Reveal className="col-span-12 sm:col-span-6 lg:col-span-4" delay={70}>
              <div className="card card-hover relative flex h-full min-h-[300px] flex-col justify-between overflow-hidden p-7">
                <div
                  className="absolute -right-14 -top-14 h-52 w-52 rounded-full opacity-60 blur-2xl"
                  style={{ background: 'radial-gradient(circle, #6c5cff66, transparent 70%)' }}
                />
                <div className="relative">
                  <span className="chip chip-violet chip-mono">Multilingual</span>
                  <h3 className="mt-5 text-[1.6rem] font-bold leading-[1.05] tracking-[-0.03em]">
                    Your menu, in <span className="serif-italic font-normal">12</span> languages.
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-ink/60">
                    One tap flips the whole experience — buttons, allergens and dish translations —
                    including right-to-left Arabic.
                  </p>
                </div>
                <div className="relative mt-6 flex items-end gap-1.5">
                  {['EN', 'ES', 'FR', 'AR', 'JA', 'DE', 'IT', '한'].map((lang, i) => (
                    <span
                      key={lang}
                      className="flex h-11 flex-1 items-center justify-center rounded-xl border border-white/70 bg-white/70 text-[11px] font-bold shadow-sm backdrop-blur"
                      style={{ transform: `translateY(${i % 2 ? -6 : 0}px) rotate(${(i % 3) - 1}deg)` }}
                    >
                      {lang}
                    </span>
                  ))}
                </div>
              </div>
            </Reveal>

            {/* E — liquid glass visual */}
            <Reveal className="col-span-12 sm:col-span-6 lg:col-span-4" delay={140}>
              <div className="glass-dark sheen card-hover relative flex h-full min-h-[300px] flex-col items-center justify-center overflow-hidden rounded-[2rem] p-7 text-center">
                <div className="absolute inset-0 bg-dots-light opacity-25" />
                {/* layered liquid glass squircle */}
                <div className="relative">
                  <div className="absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime/30 blur-3xl" />
                  <div className="relative flex h-32 w-32 flex-col items-center justify-center gap-1 overflow-hidden rounded-[2rem] border border-white/15 bg-gradient-to-b from-white/15 to-white/[0.02] shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_24px_50px_-20px_rgba(0,0,0,0.8)]">
                    <div className="absolute left-3 right-3 top-1.5 h-10 rounded-full bg-white/15 blur-md" />
                    <span className="relative h-8 w-[72%] rounded-full bg-gradient-to-r from-lime via-emerald-300 to-sky opacity-90 shadow-[0_0_28px_rgba(201,242,77,0.6)]" />
                    <span className="relative h-8 w-[54%] rounded-full bg-gradient-to-r from-violet via-fuchsia-400 to-coral opacity-85 shadow-[0_0_24px_rgba(108,92,255,0.55)]" />
                    <span className="relative h-8 w-[36%] rounded-full bg-gradient-to-r from-amber-300 to-orange-400 opacity-85 shadow-[0_0_22px_rgba(255,180,60,0.55)]" />
                  </div>
                </div>
                <h3 className="relative mt-6 text-[1.45rem] font-bold leading-tight tracking-[-0.03em]">
                  Looks expensive.
                  <br />
                  <span className="serif-italic font-normal text-lime">Costs nothing.</span>
                </h3>
                <p className="relative mt-2 max-w-[240px] text-[13px] leading-relaxed text-white/60">
                  Menus that feel like a flagship app — on every phone, every time.
                </p>
              </div>
            </Reveal>

            {/* F — live in 60 seconds */}
            <Reveal className="col-span-12 lg:col-span-4" delay={210}>
              <div className="card card-hover relative flex h-full min-h-[300px] flex-col justify-between p-7">
                <div>
                  <span className="chip chip-ink chip-mono">Setup</span>
                  <h3 className="mt-5 text-[1.6rem] font-bold leading-[1.05] tracking-[-0.03em]">
                    Live in <span className="serif-italic font-normal">60 seconds.</span>
                  </h3>
                </div>
                <ol className="mt-6 space-y-3">
                  {[
                    ['01', 'Name your restaurant', 'That’s the only required field.'],
                    ['02', 'Drop in your dishes', 'Or add them later — take your time.'],
                    ['03', 'Print your QR & go', 'Customers scan. You get orders.'],
                  ].map(([n, title, sub]) => (
                    <li key={n} className="flex items-start gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink font-mono text-[10px] font-medium text-lime">
                        {n}
                      </span>
                      <div>
                        <p className="text-sm font-semibold leading-tight">{title}</p>
                        <p className="text-xs text-ink/60">{sub}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ============ DESIGN STUDIO ============ */}
      <section id="designs" className="relative scroll-mt-24 py-16 sm:py-24">
        <div className="wrap">
          <Reveal>
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <span className="eyebrow">
                  <span className="h-1.5 w-1.5 rounded-full bg-coral" /> Design studio
                </span>
                <h2 className="mt-3 text-[clamp(2.1rem,4.8vw,3.6rem)] font-bold leading-[0.95] tracking-[-0.045em]">
                  Six restaurant identities.
                  <br />
                  <span className="serif-italic font-normal text-ink/60">One scan.</span>
                </h2>
                <p className="mt-4 max-w-xl text-[14.5px] leading-relaxed text-ink/60">
                  Your menu shouldn&apos;t look like a spreadsheet. Choose an art-directed theme in
                  Settings and every dish card, hero, accent and button transforms — no designer,
                  no rebuild, no extra cost.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {DISH_PHOTOS.slice(0, 5).map((p, i) => (
                  // eslint-disable-next-line @next/next/no-img-element -- dynamic uploads and dish photos are served through the uploads proxy
                  <img
                    key={p.id}
                    src={p.url}
                    alt={p.label}
                    loading="lazy"
                    className="h-14 w-14 rounded-2xl object-cover shadow-[0_10px_24px_-12px_rgba(11,11,12,0.5)] ring-2 ring-paper"
                    style={{ marginInlineStart: i === 0 ? 0 : -18, transform: `rotate(${(i - 2) * 3}deg)` }}
                  />
                ))}
                <span className="ms-2 max-w-[110px] font-mono text-[9.5px] uppercase leading-relaxed tracking-[0.12em] text-ink/60">
                  + built-in dish photo library
                </span>
              </div>
            </div>
          </Reveal>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MENU_TEMPLATES.map((tpl, idx) => {
              const sample = [
                { name: 'Truffle Smash Burger', price: 17.5, img: '/dishes/burger.jpg' },
                { name: 'Miso Glazed Salmon', price: 24, img: '/dishes/salmon.jpg' },
                { name: 'Yuzu Spritz', price: 11, img: '/dishes/spritz.jpg' },
              ];
              return (
                <Reveal key={tpl.id} delay={idx * 60}>
                  <article
                    className="group relative overflow-hidden rounded-[1.8rem] p-2.5 shadow-[0_28px_60px_-32px_rgba(11,11,12,0.45)] ring-1 ring-ink/10 transition duration-500 hover:-translate-y-1.5 hover:shadow-[0_38px_70px_-30px_rgba(11,11,12,0.5)]"
                    style={{ background: tpl.bg, color: tpl.ink }}
                  >
                    <div
                      className="sheen relative overflow-hidden rounded-[1.35rem] px-4 pb-5 pt-4"
                      style={{ background: `linear-gradient(150deg, ${tpl.hero[0]}, ${tpl.hero[1]})` }}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="rounded-full px-2.5 py-1 font-mono text-[8.5px] uppercase tracking-[0.14em]"
                          style={{ background: tpl.accent, color: tpl.accentInk }}
                        >
                          Table 12
                        </span>
                        <span className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-white/60">
                          Digital menu
                        </span>
                      </div>
                      <h3 className="mt-5 text-[1.7rem] font-bold leading-[0.95] tracking-[-0.04em] text-white">
                        {tpl.name.split(' ')[0]}
                        <span className="serif-italic font-normal" style={{ color: tpl.accent }}>
                          .
                        </span>
                      </h3>
                      <p className="mt-1 max-w-[210px] text-[11px] leading-snug text-white/60">
                        {tpl.tagline}
                      </p>
                    </div>

                    <div className="space-y-2 px-1 pb-1 pt-3">
                      {sample.map(it => (
                        <div
                          key={it.name}
                          className="flex items-center gap-2.5 rounded-[1.05rem] p-2"
                          style={{
                            background: tpl.card,
                            border: `1px solid color-mix(in srgb, ${tpl.ink} 9%, transparent)`,
                          }}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- dynamic uploads and dish photos are served through the uploads proxy */}
                          <img src={it.img} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-xl object-cover" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11px] font-bold leading-tight">{it.name}</p>
                            <p className="mt-0.5 text-[9px] opacity-50">Chef&apos;s pick · fresh daily</p>
                          </div>
                          <span className="shrink-0 text-[11px] font-bold" dir="ltr">
                            ${it.price.toFixed(2)}
                          </span>
                        </div>
                      ))}
                      <div className="flex items-center justify-between px-1.5 pt-1.5">
                        <div className="flex gap-1">
                          {tpl.swatches.map(c => (
                            <span
                              key={c}
                              className="h-3 w-3 rounded-full ring-1 ring-black/10"
                              style={{ background: c }}
                            />
                          ))}
                        </div>
                        <span
                          className="rounded-full px-3 py-1.5 text-[10px] font-bold"
                          style={{ background: tpl.accent, color: tpl.accentInk }}
                        >
                          View order →
                        </span>
                      </div>
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>

          <Reveal delay={120}>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              <div className="card flex items-start gap-3 rounded-[1.6rem] p-4 sm:p-5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-ink text-lime">
                  <FileText className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-[14.5px] font-bold tracking-tight">PDF menu? Drop it in.</h3>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-ink/60">
                    Upload a printed PDF or paste text. The parser pulls out categories, dishes,
                    descriptions and prices on your device, shows a live preview, and imports only
                    what you approve.
                  </p>
                </div>
              </div>
              <div className="card flex items-start gap-3 rounded-[1.6rem] p-4 sm:p-5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-violet text-white">
                  <Upload className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-[14.5px] font-bold tracking-tight">Dish photos that sell.</h3>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-ink/60">
                    Upload a dish photo straight from your phone, paste a URL, or pick from the
                    bundled photo library. Photos appear in cards, dish sheets, the cart and starter
                    menus.
                  </p>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ============ 2027 EXTRAS ============ */}
      <section className="wrap pb-6 sm:pb-10">
        <Reveal>
          <div className="glass-dark sheen relative overflow-hidden rounded-[2.5rem] p-7 sm:p-10">
            <div className="absolute inset-0 bg-dots-light opacity-25" />
            <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-70 blur-2xl" style={{ background: 'radial-gradient(circle, #c9f24d44, transparent 70%)' }} />
            <div className="absolute -bottom-28 -left-20 h-72 w-72 rounded-full opacity-60 blur-2xl" style={{ background: 'radial-gradient(circle, #6c5cff55, transparent 70%)' }} />
            <div className="relative flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <span className="chip chip-lime chip-mono">2027 standard · all free</span>
                <h2 className="mt-4 max-w-xl text-[clamp(2rem,4.2vw,3rem)] font-bold leading-[0.98] tracking-[-0.04em] text-white">
                  The details others <span className="serif-italic font-normal text-lime">charge extra</span> for.
                </h2>
              </div>
              <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
                Live tracking, allergen filters, dish sheets, table-side service bells, printable
                kitchen tickets, poster studio, review boosters and a recovery link — none of it
                behind a paywall.
              </p>
            </div>
            <div className="relative mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {EXTRAS.map(extra => {
                const Icon = extra.icon;
                return (
                  <div key={extra.title} className="rounded-[1.5rem] border border-white/10 bg-white/[0.05] p-4 backdrop-blur-md transition duration-300 hover:border-white/20 hover:bg-white/[0.09] sm:p-5">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${extra.accent}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <h3 className="mt-3.5 text-[15px] font-bold leading-tight tracking-[-0.01em] text-white">{extra.title}</h3>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/60">{extra.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </Reveal>
      </section>

      {/* ============ QR MODES ============ */}
      <section id="modes" className="relative scroll-mt-24 overflow-hidden py-16 sm:py-24">
        <div className="pointer-events-none absolute inset-0 -z-0">
          <div className="orb orb-lime right-[-12%] top-[10%] h-[380px] w-[380px] opacity-40 animate-drift" />
          <div className="orb orb-violet left-[-14%] bottom-[0%] h-[420px] w-[420px] opacity-35 animate-drift [animation-delay:-8s]" />
        </div>
        <div className="wrap relative">
          <Reveal>
            <div className="mx-auto mb-12 max-w-2xl text-center sm:mb-16">
              <span className="eyebrow justify-center">
                <span className="h-1.5 w-1.5 rounded-full bg-violet" /> One menu, six ways to serve
              </span>
              <h2 className="display-xl mt-4 text-[clamp(2.4rem,5.5vw,4rem)]">
                Pick a mode. <span className="serif-italic">Any mode.</span>
              </h2>
              <p className="mx-auto mt-4 max-w-md text-[15px] leading-relaxed text-ink/60">
                Every mode is included in the free plan. Mix and match across tables, rooms,
                counters, and windows.
              </p>
            </div>
          </Reveal>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MODES.map((mode, i) => (
              <Reveal key={mode.name} delay={i * 60}>
                <div className="card card-hover group relative h-full overflow-hidden rounded-[1.8rem] p-6">
                  <div
                    className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-60"
                    style={{ background: `radial-gradient(circle, ${mode.glow}99, transparent 70%)` }}
                  />
                  <div className="relative flex items-start justify-between">
                    <ModeIconTile icon={mode.icon} glow={mode.glow} />
                    <span className="chip chip-glass chip-mono">{mode.tag}</span>
                  </div>
                  <h3 className="relative mt-5 text-xl font-bold tracking-[-0.02em]">{mode.name}</h3>
                  <p className="relative mt-1.5 text-sm leading-relaxed text-ink/60">{mode.desc}</p>
                  <div className="relative mt-5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink/60 transition-colors group-hover:text-ink/70">
                    Included free
                    <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ============ HOW IT WORKS ============ */}
      <section className="wrap py-16 sm:py-24">
        <Reveal>
          <div className="mb-10 max-w-2xl sm:mb-14">
            <span className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-lime" /> How it works
            </span>
            <h2 className="display-xl mt-4 text-[clamp(2.4rem,5.5vw,4rem)]">
              Three steps. <span className="serif-italic">No</span> onboarding maze.
            </h2>
          </div>
        </Reveal>
        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              n: '01',
              title: 'Create your restaurant',
              body: 'A name is all we ask for. No email, no password, no “verify your identity” nonsense. Your browser keeps the keys.',
              accent: 'bg-lime text-ink',
              icon: 'store',
            },
            {
              n: '02',
              title: 'Build the menu',
              body: 'Add categories and dishes with prices, photos-in-words, allergens, and dietary tags. Watch the live preview update as you go.',
              accent: 'bg-violet text-white',
              icon: 'menu',
            },
            {
              n: '03',
              title: 'Generate & share',
              body: 'Pick a QR mode, generate your code, download it, and put it on every table. Orders start flowing to your dashboard.',
              accent: 'bg-coral text-white',
              icon: 'qr',
            },
          ].map((step, i) => (
            <Reveal key={step.n} delay={i * 100}>
              <div className="card card-hover relative h-full overflow-hidden p-7 sm:p-8">
                <div className="flex items-center justify-between">
                  <span className="display-xl text-[3.4rem] leading-none text-ink/10">{step.n}</span>
                  <span className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-inner ${step.accent}`}>
                    <FeatureIcon name={step.icon} />
                  </span>
                </div>
                <h3 className="mt-6 text-[1.45rem] font-bold leading-tight tracking-[-0.03em]">{step.title}</h3>
                <p className="mt-2.5 text-[14px] leading-relaxed text-ink/60">{step.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ============ PRICING ============ */}
      <section id="pricing" className="wrap scroll-mt-24 py-16 sm:py-24">
        <Reveal>
          <div className="glass-dark sheen relative overflow-hidden rounded-[2.5rem] p-7 sm:rounded-[3rem] sm:p-12 lg:p-16">
            <div className="absolute inset-0 bg-dots-light opacity-25" />
            <div
              className="absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full opacity-70 blur-2xl"
              style={{ background: 'radial-gradient(circle, #c9f24d55, transparent 70%)' }}
            />
            <div
              className="absolute -bottom-32 -left-20 h-[360px] w-[360px] rounded-full opacity-60 blur-2xl"
              style={{ background: 'radial-gradient(circle, #6c5cff55, transparent 70%)' }}
            />
            <div className="relative grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
              <div>
                <span className="chip chip-lime chip-mono">Pricing</span>
                <h2 className="display-xl mt-5 text-[clamp(2.6rem,6vw,4.6rem)] text-white">
                  Free.
                  <br />
                  <span className="serif-italic font-normal text-lime">Forever.</span>
                  <br />
                  Genuinely.
                </h2>
                <p className="mt-5 max-w-md text-[15px] leading-relaxed text-white/60">
                  Not free-for-30-days. Not free-until-you-need-ordering. The whole product is free,
                  because a great menu shouldn&apos;t be a luxury.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link href="/dashboard/onboarding" className="btn-primary btn-lg justify-center">
                    Start my free menu <span aria-hidden="true">→</span>
                  </Link>
                  <Link href="/dashboard" className="btn-outline btn-lg justify-center border-white/20 bg-white/5 text-white hover:bg-lime hover:text-ink">
                    Open dashboard
                  </Link>
                </div>
                <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-white/60">
                  No signup · No credit card · No ads
                </p>
              </div>

              <div className="relative">
                <div className="glass rounded-[2rem] p-6 text-ink sm:p-8">
                  <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">The only plan</p>
                      <p className="mt-2 display-xl text-6xl sm:text-7xl">
                        <span className="serif-italic">$</span>0
                      </p>
                    </div>
                    <span className="chip chip-lime chip-mono mb-1">Everything included</span>
                  </div>
                  <ul className="mt-6 grid gap-2.5 text-sm sm:grid-cols-2">
                    {[
                      'Unlimited menu items',
                      'All 6 QR modes',
                      'Online ordering',
                      'Allergen labels',
                      'Dietary tags',
                      '12 languages · RTL ready',
                      'Guest mode — no signup',
                      'Optional account sync',
                    ].map(item => (
                      <li key={item} className="flex items-center gap-2 text-ink/75">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lime text-ink">
                          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        </span>
                        {item}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-6 rounded-2xl bg-ink px-4 py-3 text-center text-[13px] font-medium text-white/70">
                    “What&apos;s the catch?” <span className="text-lime">There isn&apos;t one.</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ============ TESTIMONIALS ============ */}
      <section className="wrap py-12 sm:py-20">
        <Reveal>
          <div className="mb-10 text-center">
            <span className="eyebrow justify-center">
              <span className="h-1.5 w-1.5 rounded-full bg-coral" /> Word on the street
            </span>
            <h2 className="display-xl mt-4 text-[clamp(2.2rem,5vw,3.4rem)]">
              Restaurants <span className="serif-italic">love</span> it.
            </h2>
          </div>
        </Reveal>
        <div className="grid gap-4 md:grid-cols-3 sm:gap-5">
          {[
            {
              quote: 'We swapped 40 laminated menus for one QR code. Our regulars thought we hired a design agency. We did not.',
              name: 'Maya R.',
              role: 'Owner · Casa Verde',
              color: 'bg-lime',
              initial: 'M',
            },
            {
              quote: 'Setup took less time than brewing a pot of coffee. The no-signup thing is what sold me — I was building a menu before I could talk myself out of it.',
              name: 'Daniel K.',
              role: 'Chef · Smoke & Salt',
              color: 'bg-violet text-white',
              initial: 'D',
            },
            {
              quote: 'Allergen labels and multilingual menus used to be a headache. Now tourists order confidently and my staff repeats fewer questions.',
              name: 'Sofia L.',
              role: 'GM · Hotel Aurora',
              color: 'bg-coral text-white',
              initial: 'S',
            },
          ].map((t, i) => (
            <Reveal key={t.name} delay={i * 80}>
              <figure className="card card-hover flex h-full flex-col justify-between rounded-[1.8rem] p-7">
                <div>
                  <div className="flex gap-0.5 text-amber-500" aria-label="5 out of 5 stars">
                    {'★★★★★'.split('').map((s, idx) => (
                      <span key={idx}>{s}</span>
                    ))}
                  </div>
                  <blockquote className="mt-4 text-[15px] leading-relaxed text-ink/80">
                    “{t.quote}”
                  </blockquote>
                </div>
                <figcaption className="mt-6 flex items-center gap-3">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-full font-bold ${t.color}`}>
                    {t.initial}
                  </span>
                  <div>
                    <p className="text-sm font-semibold leading-tight">{t.name}</p>
                    <p className="text-xs text-ink/60">{t.role}</p>
                  </div>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ============ FAQ ============ */}
      <section id="faq" className="wrap scroll-mt-24 py-16 sm:py-24">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <Reveal>
            <div>
              <span className="eyebrow">
                <span className="h-1.5 w-1.5 rounded-full bg-lime" /> FAQ
              </span>
              <h2 className="display-xl mt-4 text-[clamp(2.4rem,5vw,3.6rem)]">
                Good <span className="serif-italic">questions.</span>
              </h2>
              <p className="mt-4 max-w-xs text-[15px] leading-relaxed text-ink/60">
                Still curious? Start building — it&apos;s free and you can&apos;t break anything.
              </p>
              <Link href="/dashboard/onboarding" className="btn-primary mt-6">
                Build my menu <span aria-hidden="true">→</span>
              </Link>
            </div>
          </Reveal>

          <Reveal delay={100}>
            <div className="card overflow-hidden rounded-[1.8rem] px-2">
              {FAQS.map((faq, i) => (
                <details key={faq.q} className="faq-item group border-b border-ink/[0.07] last:border-0" open={i === 0}>
                  <summary className="flex items-center justify-between gap-4 px-5 py-5 sm:px-6">
                    <span className="text-[15px] font-semibold tracking-[-0.01em] sm:text-base">{faq.q}</span>
                    <span className="faq-plus flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ink/10 bg-white/70 text-lg font-light leading-none transition-all duration-300">
                      +
                    </span>
                  </summary>
                  <div className="faq-body px-5 pb-6 sm:px-6">
                    <p className="max-w-xl text-[14px] leading-relaxed text-ink/60">{faq.a}</p>
                  </div>
                </details>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ============ FINAL CTA ============ */}
      <section className="wrap pb-16 sm:pb-24">
        <Reveal>
          <div className="relative overflow-hidden rounded-[2.5rem] border border-ink/10 bg-lime px-6 py-14 text-center sm:rounded-[3rem] sm:px-10 sm:py-20">
            <div className="absolute inset-0 bg-dots opacity-[0.15]" />
            <div className="absolute -left-20 -top-20 h-72 w-72 rounded-full bg-white/40 blur-3xl" />
            <div className="absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-violet/25 blur-3xl" />
            <div className="relative mx-auto max-w-3xl">
              <span className="chip chip-ink chip-mono">Your move, chef</span>
              <h2 className="display-xl mt-5 text-[clamp(2.6rem,7vw,5.2rem)]">
                Your menu deserves
                <br />
                a <span className="serif-italic font-normal">glow-up.</span>
              </h2>
              <p className="mx-auto mt-5 max-w-md text-[15px] leading-relaxed text-ink/65">
                No signup. No credit card. No excuses. Your first QR code is about a minute away.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link href="/dashboard/onboarding" className="btn-dark btn-lg bg-ink text-lime hover:bg-white hover:text-ink">
                  Build my menu — free <span aria-hidden="true">→</span>
                </Link>
                <Link href="/dashboard" className="btn-outline btn-lg bg-white/40">
                  I already have a menu
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ============ FOOTER ============ */}
      <footer className="border-t border-ink/[0.08] bg-paper-2/60">
        <div className="wrap py-12">
          <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-xs">
              <Logo />
              <p className="mt-3 text-sm leading-relaxed text-ink/60">
                The free QR menu &amp; ordering platform for restaurants that want to look as good
                as their food tastes.
              </p>
              <span className="chip chip-glass chip-mono mt-4">
                <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Free forever · No signup
              </span>
            </div>
            <div className="flex gap-12 text-sm">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">Product</p>
                <ul className="mt-3 space-y-2 text-ink/65">
                  <li><a href="#features" className="transition hover:text-ink">Features</a></li>
                  <li><a href="#modes" className="transition hover:text-ink">QR modes</a></li>
                  <li><a href="#pricing" className="transition hover:text-ink">Pricing</a></li>
                  <li><a href="#faq" className="transition hover:text-ink">FAQ</a></li>
                </ul>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/60">Start</p>
                <ul className="mt-3 space-y-2 text-ink/65">
                  <li><Link href="/dashboard/onboarding" className="transition hover:text-ink">Create a restaurant</Link></li>
                  <li><Link href="/dashboard" className="transition hover:text-ink">Dashboard</Link></li>
                  <li><Link href="/login" className="transition hover:text-ink">Sign in</Link></li>
                  <li><Link href="/signup" className="transition hover:text-ink">Create account</Link></li>
                </ul>
              </div>
            </div>
          </div>
          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-ink/[0.07] pt-6 text-xs text-ink/60 sm:flex-row sm:items-center">
            <p>© {new Date().getFullYear()} QRMenu. Built for hungry people.</p>
            <p className="font-mono uppercase tracking-[0.14em]">Scan · Salivate · Order</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
