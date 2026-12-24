# DineFlow — In-Restaurant Food Ordering & Operations Platform

Cross-platform dine-in QR ordering, self-pickup takeaway, Staff Counter POS, Kitchen Display System (KDS), and Owner Analytics Portal built with TypeScript across a single npm workspace monorepo.

## Monorepo Layout (`backend/`)

- `backend/packages/shared`: Shared TypeScript enums, integer minor-unit currency (`formatMoney`), inclusive/exclusive CGST/SGST tax engine (`calculateTax`), state machines, and Zod schemas (`@food-platform/shared`).
- `backend/apps/api`: Express + Socket.io + Prisma PostgreSQL backend (`port 4000`).
- `backend/apps/web`: Next.js 15 App Router web platform (`port 3000`) serving Customer QR/Takeaway web UI (`/t/[token]`, `/takeaway`), Staff Counter Tablet (`/staff`), Kitchen Display (`/kds`), and Owner Portal (`/admin/*`).
- `backend/apps/mobile`: Expo SDK 58 React Native TypeScript mobile app (`port 8081` web preview) with in-app `expo-camera` QR scanner, AsyncStorage cart, and real-time session/takeaway tracking.

## Local Development Quick Start

From `backend/`:

```powershell
npm install
npm run build:shared
npm --workspace=apps/api exec prisma generate
npm run dev:api    # http://localhost:4000
npm run dev:web    # http://localhost:3000
```

For the Expo mobile app (`backend/apps/mobile`):

```powershell
npx expo start --web --port 8081
# or scan Expo Go QR: npx expo start
```

## Demo Credentials (`Spice Garden Bistro` Seed)

- **Owner Portal (`/admin/login`):** `owner@spicegarden.local` / `Owner@1234`
- **Staff Terminal PINs (`/staff` & `/kds`):**
  - `1111` — Vikram Mehta (`OWNER`)
  - `2222` — Amit Sharma (`WAITER_CASHIER`)
  - `3333` — Priya Nair (`WAITER_CASHIER`)
  - `4444` — Chef Rohan (`KITCHEN`, Hot Kitchen)
- **Seeded Table QR Tokens (`/t/<token>`):**
  - Table 1 (Main Hall): `t1k9p2m7x4a1`
  - Table 2 (Main Hall): `t2q8w5n3z9b2`
  - Table 3 (Main Hall): `t3r7v4c6y8m3`
  - Table 4 (Main Hall): `t4h6j2d9f1n4`
  - Table 5 (Patio): `t5p3x9k4m2q5`
  - Table 6 (Patio): `t6s8l1v5w7r6`

See [DEPLOYMENT.md](./DEPLOYMENT.md) for production deployment on Render/Railway, Vercel, Neon PostgreSQL, and Expo EAS Android APK builds.
