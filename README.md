# Sri Thirumala E-Commerce Store

Full-stack e-commerce storefront, customer account, and store-operations/inventory management platform for **Sri Thirumala Book & Stationery Store** (Station Road, Kamareddy, Telangana).

## Architecture Overview

- **`/frontend`** — React 19 + TypeScript + Vite 8 + Tailwind CSS v4 application with:
  - **Consumer Storefront** (`/`, `/home`, `/books`, `/book/:id`, `/cart`, `/checkout`, `/blog`, `/contact`)
  - **Unified Customer Auth & Account** (`/login`, `/account`)
  - **Admin & Inventory Operations Portal** (`/admin/login`, `/admin`, `/admin/inventory/*`)
- **`/backend`** — Node.js + Express 5 + Mongoose 9 REST API backed by **MongoDB Atlas** (`srithirumala` database) with:
  - Foreign-key separation between `users` and `transactions` / `orders` / `inventorytransactions` via indexed `userId` / `user` references and ACID session writes
  - Role-isolated JWT authentication (`customer` / `student` vs. `admin`), auth rate limiting, server-side pricing & Kamareddy pincode validation
  - Inventory stock deduction, pickup verification codes, product reviews, Razorpay payment verification, and Nodemailer SMTP notifications

## Tech Stack

- **Frontend:** React 19, TypeScript 6, Vite 8, Tailwind CSS v4, React Router 7, Zustand 5, TanStack React Query 5, React Hook Form + Zod 4, Framer Motion, Lucide React, Sonner, Playwright
- **Backend:** Node.js, Express 5, Mongoose 9 (MongoDB Atlas), JSON Web Tokens, bcryptjs, Multer, Nodemailer

## Documentation Index

- **[Frontend Guide](frontend/README.md)** — Routes, design tokens, state/API layer, and scripts
- **[Backend Guide](backend/README.md)** — MongoDB Atlas setup, schemas, API endpoints, security, and seeding
- **[Test Analysis & Release Readiness](TEST_ANALYSIS_README.md)** — Backend `node:test` + Playwright E2E results, root cause notes, and QA checklist status
- **[QA Testing Plan](TESTING_PLAN.md)** — Device/browser matrix and manual verification checklist
- **[Design Docs](STYLE_GUIDE.md)** — [Color Palette](COLOR_PALETTE.md), [User Palette](USER_COLOR_PALETTE.md), and [Admin Palette](ADMIN_COLOR_PALETTE.md)

## Getting Started

### Prerequisites
- Node.js (v20+ recommended)
- A MongoDB Atlas cluster (or local MongoDB instance)

### 1. Install Dependencies
```powershell
npm install
cd backend; npm install
cd ../frontend; npm install
```

### 2. Configure Environment Files
Copy the example files (never commit `.env`):
```powershell
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```
Fill in `MONGO_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `backend/.env` (see [backend/README.md](backend/README.md) for Atlas legacy/SRV tips).

### 3. Seed MongoDB Atlas
```powershell
cd backend
npm run seed
```
Seeds the 11 initial products, 2 suppliers, the configured admin user, and opening inventory transactions idempotently.

### 4. Run Locally (Frontend + Backend)
From the repository root:
```powershell
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/health`

### 5. Run Verification Suites
```powershell
# Backend unit & integration tests
cd backend; npm test

# Frontend typecheck, lint & production build
cd frontend; npm run typecheck; npm run lint; npm run build

# End-to-End Playwright suite (starts/reuses backend & frontend)
cd frontend; npm run test:e2e
```

## License

MIT License
