# Mod-Motive — Car Accessories Shop POS (PWA)

A mobile-first Progressive Web App (PWA) for car accessories shops built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **PostgreSQL** (`pg` with explicit raw SQL queries and transactional stock locking).

## Features

- **4-Digit Shop PIN Gate:** Protected via an HTTP-only HMAC-signed session cookie verified against `APP_PIN`.
- **Billing Tab:** Instant search, category pills, quick-tap cart, customer/vehicle inputs, fitting/labor charge, discount, `CASH` / `UPI` / `CARD` segmented toggle, sticky checkout bar, transactional stock deduction (`SELECT ... FOR UPDATE`), and WhatsApp receipt sharing (`wa.me/91...`).
- **Inventory Tab:** High-contrast stock rows with buy cost, sell price, margin %, low-stock red badge (`stock_qty <= low_stock_limit`), quick `+1` restock, and add/edit modal.
- **Expenses Tab:** Quick-entry form with category pills (`Rent`, `Salary`, `Electricity`, `Tea/Snacks`, `Courier`, `Other`) and chronological ledger with delete confirmation.
- **Profit & Loss (P&L) Tab:** Period switcher (`Today`, `This Month`, `All Time`), 2x2 metric grid (`Total Sales`, `Gross Profit`, `Shop Expenses`, `Net Profit`), category breakdown, and expandable recent invoices with per-bill profit.
- **iOS & Mobile PWA Ready:** Configured with `public/manifest.json`, `apple-mobile-web-app-capable`, `black-translucent` status bar, and `#09090B` theme color.

## Setup

### 1. Configure Environment Variables

Copy `.env.example` to `.env.local` and set your PostgreSQL connection string and 4-digit Shop PIN:

```bash
cp .env.example .env.local
```

```env
DATABASE_URL=postgresql://user:password@host:5432/mod_motive
APP_PIN=1234
```

### 2. Initialize Database Schema

Run `db/schema.sql` against your PostgreSQL database:

```bash
psql "$DATABASE_URL" -f db/schema.sql
```

Or paste the contents of `db/schema.sql` into your Neon / Supabase SQL Editor and execute it.

### 3. Install & Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000` on your phone or browser. On iOS Safari, tap **Share -> Add to Home Screen** to install as a full-screen standalone app.

### 4. Production Build

```bash
npm run build
npm run start
```
