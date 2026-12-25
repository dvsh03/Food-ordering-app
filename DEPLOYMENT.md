# DineFlow — Production Deployment & Demo Rehearsal Guide

## 1. PostgreSQL Database (Neon — Configured)

1. Apply schema + partial unique indexes + clean demo seed from `backend/apps/api/`:
   ```powershell
   npx prisma db push
   npx prisma db execute --file prisma/sql/partial-indexes.sql --schema prisma/schema.prisma
   npm run prisma:seed
   ```
2. Verify all 14 backend unit + integration tests pass:
   ```powershell
   # From backend/
   $env:RUN_INTEGRATION_TESTS='true'; npm run test
   ```

## 2. Backend API (`backend/apps/api` on Render or Railway)

A Render blueprint is provided at `backend/render.yaml`:
- **Root Directory:** `backend`
- **Build Command:** `npm install --include=dev && npm run build:shared && npm --workspace=apps/api run prisma:generate && npm --workspace=apps/api run prisma:deploy && npm --workspace=apps/api run build`
- **Start Command:** `npm --workspace=apps/api run start`
- **Health Check Path:** `/api/v1/health` (returns `{ "ok": true, "db": "up" }`)
- **Required Environment Variables:**
  - `NODE_ENV=production`
  - `PORT=4000` (or platform-assigned port)
  - `DATABASE_URL=<neon-postgresql-connection-string>`
  - `JWT_SECRET=<64-char-random-hex>`
  - `DEVICE_TOKEN_SECRET=<64-char-random-hex>`
  - `CORS_ORIGIN=https://<your-vercel-app>.vercel.app` (no trailing slash; comma-separated if adding extra web origins)

## 3. Web App (`backend/apps/web` on Vercel)

1. Import the GitHub repository into **Vercel** (`Next.js` framework preset).
2. Set **Root Directory** to `backend/apps/web` and ensure **Include source files outside of the Root Directory in the Build Step** is **enabled** (so `@food-platform/shared` at `backend/packages/shared` is accessible).
3. Override **Install Command** & **Build Command** (leave **Output Directory** as default `.next`):
   - **Install Command:** `cd ../.. && npm install --include=dev`
   - **Build Command:** `cd ../.. && npm run build:shared && npm --workspace=apps/web run build`
4. Set Environment Variables:
   - `NEXT_PUBLIC_API_URL=https://<your-api-domain>`
   - `NEXT_PUBLIC_SOCKET_URL=https://<your-api-domain>`
5. Deploy, copy your `https://<your-web>.vercel.app` URL into `CORS_ORIGIN` on Render, then open `/admin/tables` on the live domain to download printable Table QR stickers and the Takeaway QR poster.

## 4. Mobile App (`backend/apps/mobile` via Expo EAS Android `.apk`)

`backend/apps/mobile/eas.json` is pre-configured with an internal `.apk` preview profile (`com.dineflow.guest`):

1. Point `backend/apps/mobile/.env` to your live production API:
   ```env
   EXPO_PUBLIC_API_URL="https://<your-api-domain>"
   EXPO_PUBLIC_SOCKET_URL="https://<your-api-domain>"
   ```
2. Install EAS CLI, log in, and build the shareable `.apk`:
   ```powershell
   npm install -g eas-cli
   eas login
   cd backend\apps\mobile
   eas build -p android --profile preview
   ```

## 5. 5-Minute Live Demo Rehearsal Setup

1. **Counter Tablet (`/staff`):** Log in on `/admin/login` (`owner@spicegarden.local` / `Owner@1234`), open `/staff`, click **Quick-Register This Browser Now**, tap **Staff Attendance** to clock in Amit Sharma (`PIN: 2222`), unlock terminal with `2222` (enables order chimes), and open Cash Drawer (`₹2,000`).
2. **Kitchen Display (`/kds`):** Register browser as KDS Screen via `/admin/settings` (or Admin Login unlock), select Chef Rohan (`PIN: 4444`), and keep Hot Kitchen + Bar stations visible.
3. **Guest Phone 1 (Mobile Web or Expo App):** Scan Table 1 QR (`/t/t1k9p2m7x4a1`), customize **Paneer Tikka** with note `NO PEANUTS`, and place Round 1.
4. **Guest Phone 2:** Scan Table 1 QR, enter the 4-digit Join Code from Phone 1, order Round 2 drinks, and test **Need Water** -> Staff attendance clear -> **View & Pay Bill** -> Cashier Split Cash + UPI payment -> 80mm receipt -> Owner `/admin/reports` verification.
