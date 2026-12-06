# Sri Thirumala E-Commerce Store — Backend API

Modular Node.js + Express 5 + Mongoose 9 REST API backed by **MongoDB Atlas** (`srithirumala` database) with automatic in-memory fallbacks for offline development.

---

## Database & Foreign-Key Architecture

User identity and transaction ledgers live in dedicated collections inside the `srithirumala` MongoDB Atlas database so checkout can commit orders, payment transactions, and stock deductions inside a single ACID session (`session.withTransaction()`):

- **User Domain:** [`models/User.js`](models/User.js) (`users` collection — `bcrypt` password hashing via Mongoose 9 `pre('save')` hook, roles `'customer' | 'student' | 'admin'`, indexed `email`, `phone`, `role`).
- **Transaction & Order Domains:**
  - [`models/Transaction.js`](models/Transaction.js) (`transactions` — indexed `userId` FK → `User`, `orderId` FK → `Order`, `userSnapshot`, `gateway`, `status`, compound indexes `{ userId: 1, createdAt: -1 }` and `{ status: 1, createdAt: -1 }`).
  - [`models/Order.js`](models/Order.js) (`orders` — indexed `user` FK → `User`, `transactionId` FK → `Transaction`, `userSnapshot`, `pickupVerificationCode`, server-verified totals).
  - [`models/InventoryTransaction.js`](models/InventoryTransaction.js) (`inventorytransactions` — indexed `userId` FK → `User`, `product` FK → `Product`, audit trail for `INCOMING`, `OUTGOING`, `DAMAGED`, `RETURNED`).
- **Catalog, Suppliers & Reviews:** [`models/Product.js`](models/Product.js) (with `slug` lookup and `language_override: 'textSearchLanguage'` text index), [`models/Supplier.js`](models/Supplier.js), and [`models/Review.js`](models/Review.js).

---

## API Endpoints

| Group | Endpoints | Auth / Access |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | Public (`status`, `database: 'connected' \| 'fallback'`) |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/admin-login`, `GET /api/auth/profile` | Rate-limited (`25` req / 15 min per IP); `/register` blocks `role: 'admin'` (`403`); `/profile` requires `protect` |
| **Products** | `GET /api/products`, `GET /api/products/:id` (ObjectId or `slug`) | Public |
| **Products (Admin)** | `POST /api/products`, `PUT /api/products/:id`, `DELETE /api/products/:id` | `protect` + `adminOnly` |
| **Reviews** | `GET /api/products/:id/reviews`, `POST /api/products/:id/reviews`, `POST /api/reviews/:reviewId/helpful` | Public (`optionalAuth` attaches `user` & `verifiedPurchase`) |
| **Orders** | `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`, `PATCH /api/orders/:id/status` | `POST` uses `optionalAuth` + server-side pricing & Kamareddy pincode check (`503111`, `503110`, `503114`, `503122`); `GET` requires `protect` (scoped to owner unless admin); `PATCH` requires `protect` + `adminOnly` & validates `pickupVerificationCode` |
| **Transactions** | `GET /api/transactions`, `GET /api/transactions/my`, `GET /api/transactions/:id`, `PATCH /api/transactions/:id/status` | `protect` (scoped to owner unless admin); `PATCH` requires `adminOnly` |
| **Inventory** | `GET /api/inventory/stats`, `GET /api/inventory/transactions`, `POST /api/inventory/incoming`, `POST /api/inventory/outgoing`, `GET /api/inventory/low-stock`, `GET/POST /api/inventory/suppliers` | `protect` + `adminOnly` |
| **Payments** | `GET /api/payments/config`, `POST /api/payments/create-order`, `POST /api/payments/verify` | Public; HMAC-SHA256 signature verification via `crypto.timingSafeEqual` |
| **Uploads** | `POST /api/upload` | `protect` + `adminOnly` (Multer JPG/JPEG/PNG/WEBP, max 5 MB, served at `/uploads`) |

---

## Security Controls

- **Secrets isolation:** All credentials live in gitignored `backend/.env`. No hardcoded JWT secrets or admin passwords exist in source code (`utils/helpers.js` throws in production if `JWT_SECRET` is unset).
- **Strict role separation:** Self-registration rejects `role: 'admin'` (`403`); customer login rejects `role: 'admin'` (`403`); `protect` rejects inactive/deleted users (`401`).
- **Server-side integrity:** Order item prices, `STUDENT10` / `KMRFREE` discounts, ₹40 delivery fee, and Kamareddy delivery pincodes are verified server-side on `POST /api/orders`.
- **HTTP hardening:** Configured `CORS_ORIGINS` (in production), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `1mb` JSON limit, and disabled `X-Powered-By`.

---

## Setup, Seeding & Scripts

1. Copy `.env.example` to `.env` and fill in `MONGO_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optional `RAZORPAY_*` / `SMTP_*` keys.
   - *Windows DNS tip:* `config/db.js` automatically retries `mongodb+srv://` with public DNS (`8.8.8.8`, `1.1.1.1`) if ISP/local DNS refuses SRV records, or you can use Atlas's **Legacy URI String** (`mongodb://...`).
2. Run scripts from `backend/`:

```powershell
# Seed products, suppliers, admin user, and opening stock into MongoDB Atlas
npm run seed

# Start development server with nodemon
npm run dev

# Start production server
npm start

# Run automated backend unit & integration tests (node:test)
npm test
```
