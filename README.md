# QR Menu Platform

A production-ready Free QR Code Menu + Online Ordering Platform built with Next.js 16.5, TypeScript, and Tailwind CSS. It helps restaurants replace paper menus with QR codes, accept online orders, and manage their menu digitally — free forever.

## Features

### Free Forever Core Tier
- **Unlimited menu items** across unlimited categories
- **6 QR modes**: table, unified, hotel/room, tablet/kiosk, self-select, display-only
- **Multilingual** support (70+ languages with translation fields)
- **Allergen labels** on menu items
- **Online ordering** (pickup / dine-in / delivery)
- **Google Review boost** (QR flow leads to review page)
- **Basic analytics** (views, scans, orders)

### Restaurant Owner
- **No signup, no credit card, no forced account** — create a restaurant in seconds
- Guest mode: owner access is remembered via an HTTP-only `owner_key` cookie (365 days)
- Optional signup / login syncs menus across devices and claims any guest restaurants
- Dashboard with overview, orders, menus, QR codes tabs
- Onboarding flow to create restaurant profile
- Menu editor: categories + items with prices, allergens, dietary tags
- Order management with status updates (Pending → Preparing → Completed)
- QR code generator for all 6 modes

### Customer
- Scan QR → menu loads in browser
- Browse categories, search items
- Cart + place order (dine-in / pickup / delivery)
- Order confirmation

## Tech Stack

- **Framework**: Next.js 16.5 (App Router, Turbopack)
- **Language**: TypeScript
- **Styling**: Tailwind CSS 4 + custom "Liquid Glass × Neo-Editorial" design system (Bricolage Grotesque, Instrument Serif, JetBrains Mono)
- **Icons**: lucide-react (no emoji-dependent UI) + custom inline SVG marks
- **Motion**: CSS keyframes, scroll-reveal (`IntersectionObserver`), and glass/sheen micro-interactions
- **Database**: SQLite via better-sqlite3 (file-based locally; persisted to Vercel Blob in production)
- **Auth**: Custom session tokens (cookie-based, hashed passwords via SHA-256 salt) + cookie-scoped guest mode
- **QR**: qrcode library generating PNG data URLs (server- and client-side)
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
│   ├── api/              # REST API routes (auth, restaurants, menus, orders, qr)
│   ├── dashboard/        # Owner app: overview, menu editor, QR studio, orders, onboarding
│   ├── m/[slug]/         # Public mobile-first customer menu + ordering
│   ├── login/            # Optional owner login
│   ├── signup/           # Optional owner signup (claims guest restaurants)
│   └── page.tsx          # Landing page (design showcase + live demo QR)
├── components/           # Logo, Reveal, AppHeader, AuthShell, ToastHost
├── lib/
│   ├── db.ts             # SQLite schema, CRUD helpers, Blob snapshot persistence
│   ├── auth.ts           # Password hashing + session tokens
│   ├── ownership.ts      # Owner/guest authorization helpers shared by API routes
│   └── toast.ts          # Toast store
└── proxy.ts              # Request middleware (no forced-auth redirects)
```

### Guest mode

Creating a restaurant requires **no account**. The API sets an HTTP-only `owner_key` cookie (365 days) and scopes all owner queries to it. Optional signup claims guest restaurants (`UPDATE restaurants SET user_id = ? WHERE owner_key = ?`) and syncs them across devices. There is no forced signup or login redirect anywhere.

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | /api/auth/signup | Create owner account |
| POST | /api/auth/login | Log in (sets session cookie) |
| POST | /api/auth/logout | Destroy session |
| GET | /api/auth/me | Current session user |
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
| GET | /api/menus/[menuId]/items | List items |
| PATCH | /api/menus/[menuId]/items/[itemId] | Edit item, toggle availability, feature, allergens, dietary tags (owner only) |
| DELETE | /api/menus/[menuId]/items/[itemId] | Remove item from the menu (owner only; order history is preserved) |
| POST | /api/orders | Place an order — prices are resolved server-side; unavailable/foreign items are rejected |
| GET | /api/orders/[restaurantSlug] | List orders with line items (owner only) |
| PATCH | /api/orders/[restaurantSlug] | Update order status (owner only) |
| POST | /api/qr-codes/[slug]/generate | Generate QR code (owner only) |
| GET | /api/qr-codes/[slug] | List QR codes (owner only) |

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

Set `NODE_ENV=production`. Locally SQLite writes to `dev.db` in the project root; on Vercel it writes to `/tmp/qr-menu.db` and persists snapshots through the connected Vercel Blob store.

## Competitive Edge (vs MenuForma)

- Free forever core tier (no credit card)
- Unlimited menu items on free tier
- 6 QR modes included free
- Restaurant-first design: owner dashboard + customer menu in one product
- Open source (MIT-style public repo)
