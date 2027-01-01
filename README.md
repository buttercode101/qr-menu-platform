# QR Menu Platform

A production-ready Free QR Code Menu + Online Ordering Platform built with Next.js 16.5, TypeScript, and Tailwind CSS. It helps restaurants replace paper menus with QR codes, accept online orders, and manage their menu digitally — free forever.

## Features

### Free Forever Core Tier
- **Unlimited menu items** across unlimited categories
- **6 QR modes**: table, unified, hotel/room, tablet/kiosk, self-select, display-only
- **Multilingual menus**: 12 languages with RTL (right-to-left Arabic) support and per-dish translations
- **Allergen labels & dietary tags** on every menu item
- **Online ordering**: pickup, dine-in, delivery with table/room prefill
- **Google Review boost**: QR flow leads to review page; one-tap "Rate us on Google" after orders
- **Basic analytics**: menu views, scans, orders
- **Print-ready posters**: table tents, posters and Google-review QR sheets, two-per-page
- **Guest recovery link**: one private link restores every menu on any device — no account needed
- **Six art-directed menu designs**: Liquid Glass, Bistro Paper, Midnight Supper, Riviera, Sakura and Gallery Mono — one-tap theme switching restyles the whole public menu
- **PDF menu import**: upload a printed PDF (or TXT/CSV) and extract categories, dishes, descriptions and prices on-device
- **Starter menu templates**: Café, Pizzeria, Bistro and Sushi/Izakaya skeletons with dish photos, added in one tap
- **Dish photo studio**: upload dish photos from your phone or choose from a built-in library of editorial food photos

### Restaurant Owner
- **No signup, no credit card, no forced account** — create a restaurant in seconds
- Guest mode: owner access is remembered via an HTTP-only `owner_key` cookie (365 days)
- Optional signup / login syncs menus across devices and claims any guest restaurants
- Dashboard with overview, orders, menus, QR codes tabs
- Onboarding flow to create restaurant profile
- Menu editor: categories + items with prices, allergens, dietary tags, dish photos, featured toggles, translations
- **PDF / text menu import**: drag-and-drop a PDF (read client-side with pdf.js — files never leave the browser), TXT or CSV, or paste from a doc/website; live preview before importing
- **Built-in starter menus**: four cuisine skeletons (Neighborhood Café, Wood-Fired Pizzeria, Modern Bistro, Sushi & Izakaya) with real dish photos, allergens and descriptions — appended non-destructively and fully editable
- **Dish photo studio**: upload JPG/PNG/WebP (validated by file signature, 4 MB max, stored on Vercel Blob in production) or pick from an 8-photo bundled library; photos appear in cards, dish sheets, cart and imports
- **Theme picker**: six menu design templates in Settings with live preview links
- Order management with status updates (Pending → Preparing → Completed) and live polling alerts with chimes
- **Table-side service feed**: "Call waiter" and "Request bill" requests from guests appear at the top of the kitchen feed with a chime and one-tap Done
- **Printable kitchen tickets**: a crisp 80mm ticket for any order (items, notes, table, total) straight from the order card
- Revenue insights, top dishes, busiest hour charts
- QR code generator for all 6 modes with download and print
- Restaurant settings: currency select, language ordering, accepting-orders toggle, Google review URL
- Settings and dashboard stay in sync via localStorage (sound preference)

### Customer
- Scan QR → menu loads instantly in browser
- Currency formatting to the restaurant's chosen currency
- Language switcher with RTL support; dish translations fall back to primary language
- Dietary AND allergen filters; search; sticky category bar
- Item cards with photos, featured badges, localized names/descriptions, formatted prices
- Six art-directed menu themes applied live from the owner's Settings (dark Midnight theme, warm Bistro, coastal Riviera, blush Sakura, stark Mono, signature Liquid Glass)
- **Dish detail sheet**: tap any dish for photos, full description, dietary/allergen details, quantity stepper and a note for the kitchen
- **Table service**: one-tap "Call waiter" and "Request bill" with table/room memory
- **Smart upsell**: "Goes well with" quick-add suggestions inside the cart
- Cart persisted to localStorage (unavailable items dropped on restore)
- Per-item notes; order-type selector; name/table/room (remembered per guest); kitchen note
- Order tracking sheet: 5-second polling, 3-step status stepper, cancelled state, line items/total
- Post-order rating + review form; one-tap Google review button; reorder option
- Saved last order (12h) with hero "Track order" chip

## Tech Stack

- **Framework**: Next.js 16.5 (App Router, Turbopack)
- **Language**: TypeScript
- **Styling**: Tailwind CSS 4 + custom "Liquid Glass × Neo-Editorial" design system (Bricolage Grotesque, Instrument Serif, JetBrains Mono)
- **Icons**: lucide-react (no emoji-dependent UI) + custom inline SVG marks
- **Motion**: CSS keyframes, scroll-reveal (`IntersectionObserver`), and glass/sheen micro-interactions
- **Database**: SQLite via better-sqlite3 (file-based locally; persisted to Vercel Blob in production)
- **Auth**: Custom session tokens (cookie-based, hashed passwords via SHA-256 salt) + cookie-scoped guest mode
- **QR**: qrcode library generating PNG data URLs (server- and client-side)
- **Sound**: WebAudio order chime, no asset files
- **PDF parsing**: `pdfjs-dist` running entirely in the browser (worker served from `/pdf.worker.min.mjs`)
- **Uploads**: Vercel Blob in production (OIDC or `BLOB_READ_WRITE_TOKEN`, served through `/api/uploads`), local filesystem fallback for development
- **Hardening**: security headers (`nosniff`, frame, referrer, permissions policy), per-IP rate limits on public write endpoints, magic-byte upload validation, ownership checks on every mutation
- **Deployment**: Vercel (production) / local dev server

## Design System

The interface follows a **Liquid Glass × Neo-Editorial** direction:

- **Typography**: Bricolage Grotesque for display/UI, Instrument Serif italic for editorial accents, JetBrains Mono for micro-labels
- **Palette**: paper `#f3f1ea`, ink `#0b0b0c`, lime `#c9f24d`, violet `#6c5cff`, coral `#ff6a4a`, sky `#56c8f5`
- **Surface**: frosted glass cards, dark liquid-glass panels with specular sheen, film grain overlay, floating gradient orbs, squircle icon tiles, marquee strips, and bento grids
- **Tokens & utilities**: defined in `src/app/globals.css` under `@theme inline`, with shared components in `src/components/` (`Logo`, `Reveal`, `AppHeader`, `AuthShell`, `ToastHost`)
- **Dish tiles**: editorial serif monograms on gradient tiles (robust across platforms without emoji fonts)
- **Mobile-first**: every flow — landing, menu editor (with live phone preview), QR studio, orders, and the customer menu — is tuned for phones first

## Getting Started

```bash
git clone https://github.com/buttercode101/qr-menu-platform.git
cd qr-menu-platform
npm install
npm run dev
```

Open http://localhost:3000

## Environment Variables

No external API keys are required for core functionality. Locally, the database is a SQLite file `dev.db` in the project root (auto-created).

On Vercel, the SQLite database lives at `/tmp/qr-menu.db` and is snapshotted to Vercel Blob after every write (`persistDatabase()`), then restored automatically on cold start. The Blob store is connected through the Vercel project integration (`BLOB_STORE_ID`; Vercel injects `VERCEL_OIDC_TOKEN` at runtime, or set `BLOB_READ_WRITE_TOKEN`). Locally the Blob layer is skipped entirely.

## Architecture

```
src/
├── app/
│   ├── api/              # REST API routes (auth, restaurants, menus, orders, qr, public)
│   ├── dashboard/        # Owner app: overview, menu editor, QR studio, orders, settings
│   ├── m/[slug]/         # Public mobile-first customer menu + ordering
│   ├── login/            # Optional owner login
│   ├── signup/           # Optional owner signup (claims guest restaurants)
│   ├── page.tsx          # Landing page (design showcase + live demo QR)
│   └── recover/          # Guest-mode recovery key entry
├── components/           # Logo, Reveal, AppHeader, AuthShell, ToastHost
├── lib/
│   ├── db.ts             # SQLite schema, CRUD helpers, Blob snapshot persistence
│   ├── auth.ts           # Password hashing + session tokens
│   ├── ownership.ts      # Owner/guest authorization helpers shared by API routes
│   ├── templates.ts      # 6 menu design themes, 4 starter menus, dish photo library
│   ├── pdf-import.ts     # client-side PDF/file text extraction with layout-aware lines
│   ├── rate-limit.ts     # fixed-window per-IP limits for public write APIs
│   ├── toast.ts          # Toast store
│   ├── format.ts         # currency formatting, list parsing, time-ago
│   ├── i18n.ts           # 12-language dictionary + itemText / translator
│   ├── menu-import.ts    # paste-a-menu text parser
│   ├── sound.ts          # WebAudio order chime
│   └── translations.ts   # per-dish translation sanitization
├── scripts/
│   └── copy-pdf-worker.mjs # postinstall copy of pdf.js worker into /public
└── proxy.ts              # Request middleware (no forced-auth redirects)
```

### Guest mode

Creating a restaurant requires **no account**. The API sets an HTTP-only `owner_key` cookie (365 days) and scopes all owner queries to it. Optional signup claims guest restaurants (`UPDATE restaurants SET user_id = ? WHERE owner_key = ?`) and syncs them across devices. There is no forced signup or login redirect anywhere.

**Guest recovery**: if cookies are cleared or you open a new device, the recovery key shown in Settings restores access via `/recover?key=<key>` → `POST /api/auth/recover`, which swaps the `owner_key` cookie.

### Customer localStorage keys
- `qr_cart_<slug>` — cart contents, restored on return visits
- `qr_order_<slug>` — saved last order (12h) for quick reorder/tracking
- `qr_table_<slug>` / `qr_room_<slug>` — remembered table or room number for one-tap ordering & service
- `qr_menu_lang` — chosen menu language
- `qr_rated_<orderId>` — prevents duplicate ratings
- `qr_order_sound` — dashboard new-order sound preference

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | /api/auth/signup | Create owner account |
| POST | /api/auth/login | Log in (sets session cookie) |
| POST | /api/auth/logout | Destroy session |
| POST | /api/auth/recover | Guest recovery key → sets `owner_key` cookie |
| GET | /api/auth/me | Current session user |
| GET | /api/restaurants/[slug]/access | Owner-only recovery key (cookie-scoped) |
| POST | /api/restaurants | Create restaurant (guest or signed-in; creates default menu) |
| GET | /api/restaurants | List restaurants for current owner |
| GET | /api/restaurants/[slug] | Get public restaurant info (never exposes owner fields) |
| PATCH | /api/restaurants/[slug] | Update restaurant settings (owner only) |
| POST | /api/restaurants/[slug]/menus | Create menu (owner only) |
| GET | /api/restaurants/[slug]/menus | List menus |
| GET | /api/restaurants/[slug]/menu/[menuId]/categories | List categories |
| POST | /api/restaurants/[slug]/menu/[menuId]/categories | Create category (owner only) |
| GET | /api/restaurants/[slug]/menu/[menuId]/items | List items |
| POST | /api/menus/[menuId]/categories | Create category (owner only) |
| POST | /api/menus/[menuId]/items | Create item (owner only) |
| PATCH | /api/menus/[menuId]/items/[itemId] | Edit item, toggle availability, feature, allergens, dietary tags (owner only) |
| DELETE | /api/menus/[menuId]/items/[itemId] | Remove item from the menu (owner only; order history is preserved) |
| POST | /api/menus/[menuId]/items/import | Bulk create categories + items (pasted text, PDF-extracted text, or starter menu payloads with photo URLs) |
| POST | /api/uploads | Upload a dish/cover image (owner only; JPG/PNG/WebP, magic-byte checked, 4 MB max; returns a same-origin image URL) |
| GET | /api/uploads?file=… | Serve uploaded images: local files in development, or privately stored Vercel Blob objects in production (immutable cache headers) |
| POST | /api/orders | Place an order — prices are resolved server-side; unavailable/foreign items rejected; 409 when ordering paused |
| GET | /api/orders/[restaurantSlug] | List orders with line items (owner only) |
| PATCH | /api/orders/[restaurantSlug] | Update order status (owner only) |
| GET | /api/public/menu/[slug] | Public menu: restaurant + menus/categories/items, records `menu_view` |
| GET | /api/public/orders/[orderId] | Guest order tracking with line items + currency (unguessable UUID) |
| POST | /api/qr-codes/[slug]/scan | Scan attribution by `qr_id` or `mode`; counts once per session |
| GET | /api/qr-codes/[slug] | List QR codes (owner only) |
| POST | /api/qr-codes/[slug]/generate | Generate QR code (owner only) |
| POST | /api/reviews | Create a rating + review for an order |

### Ownership & authorization

Every mutating endpoint and every private read goes through `src/lib/ownership.ts` (`canManageRestaurant`). Access is granted to either the signed-in owner (`user_id`) or the guest browser holding the matching `owner_key` cookie. Unauthorized requests return `403`. Public menu data is served without any owner credentials, and order creation resolves item prices from the database rather than trusting client-supplied totals.

## Database Schema

Users, Restaurants, Menus, Categories, Items, Orders, Order Items, QR Codes, Analytics Events, Sessions, Reviews — SQLite with foreign keys cascading on delete.

## Deployment

The app is deployed on Vercel. To redeploy:

```bash
npm install -g vercel
vercel login
vercel --prod
```

Set `NODE_ENV=production`. Locally SQLite writes to `dev.db` in the project root; on Vercel it writes to `/tmp/qr-menu.db` and persists snapshots through the connected Vercel Blob store. Uploaded dish photos use the same Blob store (private access), streamed back through `/api/uploads` with immutable cache headers; locally they are written to `public/uploads/` (gitignored) and served through the same route. `npm install` runs `postinstall` to copy the pdf.js worker into `public/pdf.worker.min.mjs`.

## Competitive Edge

Free forever core tier (no credit card), unlimited menu items, six QR modes included free, 12 languages with RTL, allergen/dietary filters, PDF menu import, four starter menu templates, six art-directed menu designs, a dish photo studio with uploads and a bundled photo library, print-ready posters with Google-review QR, live order chimes and insights, and a private guest recovery link — none of it behind a paywall.
