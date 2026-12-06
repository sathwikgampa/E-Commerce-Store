# Sri Thirumala E-Commerce Store — Frontend

Web application for **Sri Thirumala Book & Stationery Store** (Station Road, Kamareddy, Telangana), built with React 19, TypeScript, Vite 8, Tailwind CSS v4, Zustand, and TanStack React Query.

---

## Overview & Architecture

1. **Consumer Storefront (`/`, `/home`, `/books`, `/book/:id`, `/cart`, `/checkout`, `/blog`, `/contact`):**
   Warm terracotta/peach editorial aesthetic (`#FF7A50` / `#B94E17` / `#FFF7F5`, *Lora* headings + *Inter* body), multi-field catalog search, live product reviews, cart stock-limit enforcement, coupons (`STUDENT10`, `KMRFREE`), and COD / Store UPI / optional Razorpay checkout.
2. **Customer Account (`/login`, `/account`):**
   Unified JWT-authenticated customer sign-in and registration backed by MongoDB (`users`, `orders`, `transactions`), order history with pickup codes, wishlist, and profile management.
3. **Admin & Inventory Operations (`/admin/login`, `/admin`, `/admin/inventory/*`):**
   Deep navy (`#0A3D91`) back-office console with Pickup Queue, Order Details, Product CRUD + image upload, Transactions ledger, and full stock ledger (`Overview`, `Incoming`, `Outgoing`, `History`, `Low stock`, `Damaged & returned`).

---

## Route Map

| Route | Component | Description |
| :--- | :--- | :--- |
| `/` | `LandingPage.tsx` | Editorial showcase landing page with curated shelves and quick search |
| `/home` | `HomePage.tsx` | Storefront homepage (logo destination) with categories, bestsellers, and journal highlights |
| `/books` | `ProductCatalog.tsx` | Searchable & filterable catalog (title, author, publisher, ISBN, category, price, rating, sort) |
| `/book/:id` | `ProductDetail.tsx` | Product specs, gallery, stock-capped quantity stepper, live customer reviews, and WhatsApp order link |
| `/cart` | `CartPage.tsx` | Persistent cart (`localStorage`), stock-capped quantity controls, coupon code (`STUDENT10`), free-delivery meter (`₹500`) |
| `/checkout` | `CheckoutPage.tsx` | Store Pickup vs. Home Delivery (Kamareddy pincodes `503111`, `503110`, `503114`, `503122`), COD / UPI / Razorpay, order confirmation |
| `/login` | `UserLogin.tsx` | Unified customer sign-in & registration connected to `/api/auth/login` and `/api/auth/register` |
| `/account` | `UserDashboard.tsx` | Unified customer dashboard (orders, pickup codes, wishlist, profile; `/dashboard` & `/portal*` redirect here) |
| `/blog`, `/blog/:id` | `BlogPage.tsx`, `BlogPostPage.tsx` | Regional exam guides & stationery articles with live recommended products |
| `/contact` | `ContactPage.tsx` | Store hours, Station Road address, Google Maps embed, and contact details |
| `/admin/login` | `AdminLogin.tsx` | Staff-only sign-in (no registration; authenticated via `POST /api/auth/admin-login`) |
| `/admin` | `AdminDashboard.tsx` | Pickup verification modal, order management, product CRUD + image upload, and Transactions tab |
| `/admin/inventory/*` | `InventoryLayout.tsx` + subpages | Stock overview, incoming/outgoing movements, audit history, low-stock thresholds, damaged/returned logs |

---

## State Management & API Layer

- **Zustand Stores (`src/store/`):**
  - `cartStore.ts` — Persisted cart (`bookstore-cart`), coupons, and `getProductMaxStock()` enforcement.
  - `wishlistStore.ts` — Persisted wishlist (`wishlist_items`).
  - `inventoryStore.ts` — Synced from `/api/products`, `/api/inventory/transactions`, and `/api/inventory/suppliers` via `syncFromBackend()`, with local fallback if offline.
- **TanStack React Query (`src/api/`):**
  - `queries.ts` — Products CRUD, image upload, orders, transactions, reviews (`GET/POST /api/products/:id/reviews`, helpfulness votes), and Razorpay config/verification.
  - `inventoryQueries.ts` — Backend sync and incoming/outgoing/threshold mutations using admin JWT headers.
- **Auth Helpers (`src/config/`):**
  - `api.ts` — Central `API_URL` and `API_ORIGIN` from `VITE_API_URL`.
  - `userAuth.ts` — Customer JWT session management with client-side `exp` expiration checks.
  - `adminAuth.ts` — Staff JWT session management verified by the backend (`role === 'admin'`).

---

## Directory Structure

```text
frontend/
├── e2e/                     # Playwright End-to-End tests (store.spec.ts)
├── public/                  # Static product images, favicon.svg, styles.css
├── src/
│   ├── api/                 # React Query hooks (queries.ts, inventoryQueries.ts)
│   ├── components/          # Navbar, Footer, BottomNavigation, ProductCard, QuickViewModal, admin/, icons/, inventory/, landing/, ui/
│   ├── config/              # api.ts, adminAuth.ts, userAuth.ts
│   ├── data/                # Regional study blog data (blogData.ts)
│   ├── lib/                 # pricing.ts (coupons, fees, Kamareddy pincodes), orderHistory.ts, utils.ts
│   ├── pages/               # Consumer pages & admin/ operations console
│   ├── store/               # Zustand stores (cartStore, wishlistStore, inventoryStore)
│   ├── types/               # TypeScript models (index.ts, inventory.ts)
│   ├── App.tsx              # Router, RequireAdmin guard, and 404 fallbacks
│   ├── index.css            # Tailwind CSS v4 @theme design tokens
│   └── main.tsx             # React entry point
├── .env.example             # Public frontend env template
├── playwright.config.ts     # Playwright config with backend/frontend webServer
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Available Scripts

```powershell
# Start Vite dev server
npm run dev

# Type-check with TypeScript
npm run typecheck

# Run ESLint
npm run lint

# Type-check + build production bundle to dist/
npm run build

# Run Playwright E2E suite (starts/reuses backend & frontend)
npm run test:e2e

# Preview production build
npm run preview
```

---

## Environment Configuration

Copy `.env.example` to `.env` (never store admin passwords or secrets in `VITE_*` variables):

| Variable | Description | Default |
| :--- | :--- | :--- |
| `VITE_API_URL` | Backend API base URL | `http://localhost:5000/api` |
| `VITE_ADMIN_SESSION_TIMEOUT` | Admin browser session duration in seconds | `86400` |

---

## Related Docs

- [`../TEST_ANALYSIS_README.md`](../TEST_ANALYSIS_README.md) — Automated test results, E2E coverage, and release readiness report
- [`../TESTING_PLAN.md`](../TESTING_PLAN.md) — Device/viewport matrix & manual QA checklist
- [`../backend/README.md`](../backend/README.md) — Backend API, MongoDB Atlas setup, and seeding
