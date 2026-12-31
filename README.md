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
- **Styling**: Tailwind CSS 4
- **Database**: SQLite via better-sqlite3 (file-based, no server needed)
- **Auth**: Custom session tokens (cookie-based, hashed passwords via SHA-256 salt)
- **QR**: qrcode library generating PNG data URLs
- **Deployment**: Vercel (production) / local dev server

## Getting Started

```bash
git clone https://github.com/buttercode101/qr-menu-platform.git
cd qr-menu-platform
npm install
npm run dev
```

Open http://localhost:3000

## Environment Variables

No external API keys required for core functionality. The database is a local SQLite file `dev.db` in the project root (auto-created).

## Architecture

```
src/
├── app/
│   ├── api/              # REST API routes (auth, restaurants, menus, orders, qr)
│   ├── dashboard/        # Restaurant owner pages
│   ├── m/[slug]/        # Public customer menu page
│   ├── login/           # Owner login
│   ├── signup/          # Owner signup
│   └── page.tsx         # Landing page
├── lib/
│   ├── db.ts            # SQLite schema + CRUD helpers
│   └── auth.ts          # Password hashing + session management
└── proxy.ts             # Auth guard for protected routes
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | /api/auth/signup | Create owner account |
| POST | /api/auth/login | Log in (sets session cookie) |
| POST | /api/auth/logout | Destroy session |
| GET | /api/auth/me | Current session user |
| POST | /api/restaurants | Create restaurant |
| GET | /api/restaurants | List restaurants |
| GET | /api/restaurants/[slug] | Get restaurant by slug |
| POST | /api/restaurants/[slug]/menus | Create menu |
| GET | /api/restaurants/[slug]/menus | List menus |
| POST | /api/menus/[menuId]/categories | Create category |
| POST | /api/menus/[menuId]/items | Create item |
| GET | /api/menus/[menuId]/items | List items |
| DELETE | /api/menus/[menuId]/items/[itemId] | Delete item |
| POST | /api/orders | Create order |
| GET | /api/orders/[restaurantSlug] | List orders |
| POST | /api/qr-codes/[slug]/generate | Generate QR code |
| GET | /api/qr-codes/[slug] | List QR codes |

## Database Schema

Users, Restaurants, Menus, Categories, Items, Orders, Order Items, QR Codes, Analytics Events, Sessions, Reviews — SQLite with foreign keys cascading on delete.

## Deployment

The app is deployed on Vercel. To redeploy:

```bash
npm install -g vercel
vercel login
vercel --prod
```

Set `NODE_ENV=production` and ensure `dev.db` is writable (SQLite file in project root).

## Competitive Edge (vs MenuForma)

- Free forever core tier (no credit card)
- Unlimited menu items on free tier
- 6 QR modes included free
- Restaurant-first design: owner dashboard + customer menu in one product
- Open source (MIT-style public repo)
