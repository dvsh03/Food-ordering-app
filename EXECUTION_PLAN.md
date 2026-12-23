# 10-Day Two-Person Execution Plan & Daily Handbook
# In-Restaurant Cross-Platform Food Ordering Platform (Dec 16 – Dec 25, 2026)

- **Project Documents:** [PRD.md](./PRD.md) | [TRD.md](./TRD.md)
- **Start Date:** Wednesday, December 16, 2026 (Day 1)
- **Hard Due Date:** Friday, December 25, 2026 (Day 10)
- **Team Size:** 2 Beginner / Intern Developers (**Person A** & **Person B**)
- **Target Deliverable:** Working, Deployed Single-Restaurant MVP across Customer Mobile Web (QR), Customer Mobile App (Expo), Staff Counter Tablet, Kitchen Display System (KDS), and Owner Admin Portal.

---

## Table of Contents
- [1. Scope Boundaries & Dec 25 Definition of Done](#1-scope-boundaries--dec-25-definition-of-done)
- [2. Team Roles, Folder Ownership & Git Workflow](#2-team-roles-folder-ownership--git-workflow)
- [3. Dependency Schedule & Anti-Blocking Rules](#3-dependency-schedule--anti-blocking-rules)
- [4. Day 1 — Wed, Dec 16: Monorepo, Database & Design System](#4-day-1--wed-dec-16-monorepo-database--design-system)
- [5. Day 2 — Thu, Dec 17: Auth, Staff PINs, Onboarding & Store Settings](#5-day-2--thu-dec-17-auth-staff-pins-onboarding--store-settings)
- [6. Day 3 — Fri, Dec 18: Menu Builder, Table QR Cards & Customer Menu UI](#6-day-3--fri-dec-18-menu-builder-table-qr-cards--customer-menu-ui)
- [7. Day 4 — Sat, Dec 19: Checkout, Idempotency & Anti-Prank Approval Gate](#7-day-4--sat-dec-19-checkout-idempotency--anti-prank-approval-gate)
- [8. Day 5 — Sun, Dec 20: Kitchen KDS, Multi-Round Hub & Table Controls](#8-day-5--sun-dec-20-kitchen-kds-multi-round-hub--table-controls)
- [9. Day 6 — Mon, Dec 21: Billing, Split Payments, Audit Logs & Gap-Free Invoices](#9-day-6--mon-dec-21-billing-split-payments-audit-logs--gap-free-invoices)
- [10. Day 7 — Tue, Dec 22: Customer Mobile App (Expo) & Automated API Tests](#10-day-7--tue-dec-22-customer-mobile-app-expo--automated-api-tests)
- [11. Day 8 — Wed, Dec 23: Owner Dashboard, Attendance, Cash Drawer & Polish](#11-day-8--wed-dec-23-owner-dashboard-attendance-cash-drawer--polish)
- [12. Day 9 — Thu, Dec 24: Full Integration & 40-Case Bug Bash](#12-day-9--thu-dec-24-full-integration--40-case-bug-bash)
- [13. Day 10 — Fri, Dec 25: Production Deployment & Live Demo Rehearsal](#13-day-10--fri-dec-25-production-deployment--live-demo-rehearsal)
- [14. Emergency Fallback Plan (If Behind Schedule)](#14-emergency-fallback-plan-if-behind-schedule)

---

## 1. Scope Boundaries & Dec 25 Definition of Done

### 1.1 What MUST Be 100% Working by Dec 25
- **Stage 1 (Owner Setup):**
  - Owner login + clean Onboarding (no premature red errors).
  - Operating hours (supports past-midnight & split shifts) + Emergency Pause switch.
  - Multi-slab tax settings (inclusive/exclusive, CGST+SGST).
  - Menu Groups, Categories, Items (`Veg`/`Non-Veg`, allergens, photos), separate Size vs. Add-On Modifier Groups.
  - Floor zones, Tables, opaque QR tokens, downloadable printable QR stickers.
  - Staff accounts with 4-digit Terminal PINs and role scoping.
- **Stage 2 (Customer Entry & Browsing):**
  - Scanning Table QR opens mobile web `/t/[token]` immediately without forced signup.
  - Takeaway mode `/takeaway` works for counter/walk-in customers.
  - Open/closed check with graceful `"View-Only Mode"` when closed or paused.
  - Search, filters, `Sold Out` display, Customization modal, persistent local cart.
- **Stage 3 (Ordering, Prank Guard & KDS):**
  - Server-side price/stock validation + `attempt_id` slow-Wi-Fi duplicate protection.
  - First order on empty table enters `WAITING_CONFIRMATION` (blocks prank orders from reaching kitchen).
  - Staff Tablet plays audio chime and lets Waiter `Approve` (generates 4-digit Friend Join Code) or `Reject` (+ `Block Device`).
  - Kitchen KDS (`/kds`) shows station-filtered tickets, live SLA color timers (`0–10m / 10–20m / 20m+`), highlighted allergy notes, item-level `Cooking / Ready / Served`, `Recall` drawer, and quick `Sold Out` button.
  - Mistake cancellations (instant before cooking / 30s Undo; Manager request during cooking).
- **Stage 4 (Multi-Round Dining, Billing & Audits):**
  - Open Table Tab (Round 1, 2, 3), Friend Join Code, Waiter verbal order entry, `Move Table`, `Merge Tables`.
  - Quick guest requests (`Call Waiter`, `Water`, `Bring Bill` with 60s cooldown).
  - `PAYMENT_IN_PROGRESS` lock, Split Payments (`Cash + UPI + Card`), sequential gap-free `INV-YYYY-XXXX` Tax Invoice numbering, auto-close & reset table to `EMPTY`, and 80mm thermal CSS print layout.
  - Manager PIN + mandatory reason `Audit Log` for all post-KOT voids, discounts, and refunds (`Credit Notes`).
- **Stage 5 (Owner Essentials):**
  - Layer 1 Countable Stock auto-deduction & auto-`Sold Out` at `0`.
  - Registered-Tablet-Only Staff Clock-In / Clock-Out + Remote Owner Attendance view.
  - Cash Drawer Shift Open/Close reconciliation + Daily Closing & Audit Reports (Excel/CSV/PDF).
- **Cross-Platform Mobile App:**
  - Expo React Native Customer App (`apps/mobile`) running on real Android/iOS via Expo Go / EAS preview APK connected to the exact same Backend API.

### 1.2 Intentionally Deferred Until After Dec 25 (Do NOT Touch Before Dec 25!)
- **Layer 2 Raw Material Inventory, Unit Conversion & Recipes** (Milestone 3 — takes 5+ days alone; keep Layer 1 countable items + manual toggle for Dec 25).
- **Live Production Payment Gateway Onboarding** (KYC/merchant approval takes days; use **Razorpay/Stripe Test Mode** or Counter Cash/UPI recording for Dec 25 demo).
- **Order From Home & Home Delivery / Rider App** (Stage 6 — schema hooks are in place, UI waits until Milestone 4).
- **Silent Native Desktop Print Bridge (`.exe`/`.dmg`)** (Use browser `window.print()` CSS `@media print` for Dec 25).

---

## 2. Team Roles, Folder Ownership & Git Workflow

### 2.1 Clear Folder Ownership (Prevents Overwriting Each Other)
- **Person A — Backend, Database & Realtime Lead:**
  - **Primary Folders:** `apps/api/**`, `packages/shared/**` (co-owns schemas/types).
  - **Responsibilities:** PostgreSQL database, Prisma migrations & seed data, REST APIs, Zod validation, money/tax/invoice math, Socket.io server, security/rate-limiting, Vitest API tests, Railway/Render + Neon deployment.
- **Person B — Frontend Web, KDS & Mobile App Lead:**
  - **Primary Folders:** `apps/web/**`, `apps/mobile/**`.
  - **Responsibilities:** Next.js UI screens (Customer QR Web, Takeaway Web, Staff Tablet, Kitchen KDS, Owner Admin), Tailwind responsive layouts, Socket.io client hooks + polling fallback, local cart persistence, 80mm print views, Expo React Native app, Vercel + EAS deployment.
- **Shared Rule for `packages/shared`:**
  - Person A defines/updates Zod schemas and TypeScript interfaces in `packages/shared` first and announces `"Pulled shared types"` in chat; Person B pulls before starting dependent UI work.

### 2.2 Simple Git Branching Workflow for Beginners
- **Never push directly to `main`!** Keep `main` always runnable for demos.
- **Daily Branch Pattern:**
  - Person A works on `feat/api-dayX-<topic>` (e.g., `feat/api-day2-auth-menu`).
  - Person B works on `feat/ui-dayX-<topic>` (e.g., `feat/ui-day2-admin-setup`).
- **Commit & Merge Routine (Twice Daily — 1:30 PM & 6:30 PM):**
  - Run `git status` and ensure code builds (`npm run build` or `tsc --noEmit`) before pushing.
  - Open a quick Pull Request (or fast-forward merge after testing together) into `main`.
  - Both developers run `git pull origin main` every morning at 10:00 AM and every evening at 6:30 PM.

### 2.3 Daily Schedule Rhythm (8–9 Hours/Day Focus)
- **09:45 AM – 10:00 AM (Morning Standup):**
  - Check yesterday's done items.
  - Person A shares exact ready API endpoints + JSON examples for today.
  - Person B confirms which screens they are wiring today.
- **10:00 AM – 01:30 PM (Deep Work Block 1):** Core coding.
- **01:30 PM – 02:15 PM (Lunch + Quick Midday Sync):** Merge morning branch if stable.
- **02:15 PM – 06:00 PM (Deep Work Block 2):** Finish day's features + self-test.
- **06:00 PM – 06:30 PM (Integration Check & Tomorrow Prep):**
  - Person B tests Person A's newly built endpoints live.
  - Person A pushes tomorrow's schema/endpoint stubs if needed so Person B isn't blocked at 10:00 AM.

---

## 3. Dependency Schedule & Anti-Blocking Rules

### 3.1 How Person A Stays 1 Step Ahead of Person B
- **Mock-First Rule:** If Person A is still finishing a backend endpoint at 11:00 AM, Person B **never stops working**—Person B builds the UI against a temporary mock JSON file matching [TRD.md](./TRD.md) Section 15, then swaps in `fetch(API_URL + ...)` in 5 minutes once Person A merges.
- **Postman / Thunder Client Collection:** Every time Person A finishes an endpoint, Person A saves a working request in a shared `/docs/api-collection.json` committed to Git so Person B can inspect exact request/response payloads anytime without asking.

### 3.2 High-Level Dependency Map
| Day | Date | Person A Focus (Backend) | Person B Focus (Frontend + Mobile) |
| :--- | :--- | :--- | :--- |
| **Day 1** | Dec 16 | Monorepo + `packages/shared` + Full Core Prisma Schema + Seed | Monorepo UI shell + Tailwind/Next setup + Expo setup + Shared UI Kit |
| **Day 2** | Dec 17 | Auth + Tablet Lock + Staff PINs + Onboarding/Hours/Tax APIs | Owner Login + Onboarding Wizard + Settings (Hours/Tax) + Staff Page |
| **Day 3** | Dec 18 | Menu/Modifier CRUD + Table QR APIs + Public Bootstrap/Menu + Upload Sign | Admin Menu Builder + Table QR Print Page + Customer Menu & Cart UI |
| **Day 4** | Dec 19 | `POST /orders` + Idempotency + `TableSession` Auto-Open + Approve/Reject | Customer Checkout + Undo Timer + Staff Tablet PIN Lock + Approval Chime |
| **Day 5** | Dec 20 | Socket.io Rooms + KDS APIs + Service Requests + Move/Merge Tables | Kitchen `/kds` Screen + Active Table Hub + Join Code + Waiter Table Controls |
| **Day 6** | Dec 21 | Billing Lock + Split Payments + Gap-Free Invoices + Audit/Refunds | Customer Bill/Pay + Staff Split Payment Modal + 80mm Print + Manager Void Modal |
| **Day 7** | Dec 22 | Layer 1 Stock Auto-Deduct + Reports/History APIs + Vitest API Suite | **Full Customer Mobile App (`apps/mobile` Expo)** wired to live API |
| **Day 8** | Dec 23 | Tablet-Only Attendance + Cash Drawer Close + Bug Fixes | Owner Dashboard + Attendance UI + Cash Drawer UI + Reports/History + 390px Polish |
| **Day 9** | Dec 24 | **Bug Bash, Load/Race-Condition QA & Fixes (Feature Freeze!)** | **Bug Bash, Mobile Browser/Expo QA & Fixes (Feature Freeze!)** |
| **Day 10** | Dec 25 | Deploy DB + API + Seed Demo + Monitor Logs | Deploy Web + Build Expo APK + Print QRs + Final Rehearsal |

---

## 4. Day 1 — Wed, Dec 16: Monorepo, Database & Design System

### 4.1 Day 1 Goal (Definition of Done)
- Both laptops run `apps/api`, `apps/web`, and `apps/mobile` locally without errors, connected to PostgreSQL with sample seeded restaurant data.

### 4.2 Person A Tasks (Backend & Database)
- **Morning (10:00 AM – 01:30 PM):**
  - Initialize root `package.json` with npm/pnpm workspaces (`apps/*`, `packages/*`) and root `.gitignore` + `.env.example`.
  - Create `packages/shared`:
    - Write integer money helpers: `formatMoney(minorUnits, currency)`, `calculateLineTotal()`, `calculateTax(amountMinor, rateBps, inclusive)`.
    - Define strict TypeScript enums: `Role`, `OrderType`, `OrderStatus`, `TableSessionStatus`, `DietaryType`, `PaymentMethod`, `AuditActionType`.
    - Write initial Zod schemas for Login, MenuItem, and CreateOrder.
  - Initialize `apps/api` (Express + TypeScript + `tsx` dev server + `cors` + `helmet` + error-handler middleware).
- **Afternoon (02:15 PM – 06:00 PM):**
  - Initialize Prisma (`npx prisma init`) connected to local Docker PostgreSQL or Neon dev branch.
  - Author `prisma/schema.prisma` covering **all core tables** from [TRD.md](./TRD.md) Section 5:
    - `restaurants`, `operating_hours`, `tax_slabs`, `tax_components`, `registered_devices`
    - `staff_users`, `staff_shifts`, `attendance_logs`
    - `menu_groups`, `menu_categories`, `menu_items`, `modifier_groups`, `modifier_options`, `menu_item_modifier_groups`
    - `floor_zones`, `tables`, `table_sessions`, `table_session_participants`, `table_session_tables`, `service_requests`
    - `orders`, `order_items`, `order_item_modifiers`, `blocked_devices`
    - `invoice_sequences`, `invoices`, `payments`, `credit_notes`, `cash_drawer_shifts`, `cash_drawer_movements`, `audit_logs`, `meal_ratings`
  - Add PostgreSQL unique indexes (`qr_token`, `attempt_id`), and append the partial unique index (`idx_payments_gateway_id WHERE gateway_payment_id IS NOT NULL`) directly in the generated `migration.sql` (since Prisma schema syntax doesn't natively express `WHERE` partial indexes).
  - Run `npx prisma migrate dev --name init`.
  - Write `prisma/seed.ts`: 1 demo restaurant (`Spice Garden Bistro`), 2 tax slabs (`5% Food`, `18% Drinks`), 7-day hours, 1 Owner + 2 Waiters + 1 Kitchen Cook (with hashed passwords/PINs), 2 floors, 6 tables with opaque QR tokens, 3 categories, 12 dishes (including 2 countable sodas), and Size + Add-On modifier groups.
  - Create `GET /api/v1/health` returning DB connection status.

### 4.3 Person B Tasks (Frontend & Mobile Shell)
- **Morning (10:00 AM – 01:30 PM):**
  - Initialize `apps/web` with Next.js (App Router, TypeScript, Tailwind CSS) configured to import `@food-platform/shared`.
  - Configure clean base theme tokens (brand primary CSS variable, Veg green / Non-Veg red indicator dots, readable font sizes).
  - Create shared API fetch wrapper (`lib/api.ts`) that handles standard `{ error: { code, message } }` responses cleanly.
- **Afternoon (02:15 PM – 06:00 PM):**
  - Build core reusable UI components in `apps/web/src/components`:
    - `Button` (with built-in `isLoading` spinner that auto-disables to block double-clicks!).
    - `Modal / BottomSheet` (mobile-friendly slide-up sheet on phones, centered modal on desktop).
    - `Badge` (`Sold Out`, `Veg`, `Non-Veg`, `Cooking`, `Ready`, `Pending`).
    - `AdminSidebar` layout tested at `1280×720` with proper `overflow-y-auto` so bottom links never clip!
  - Initialize `apps/mobile` using `npx create-expo-app` (TypeScript), install `expo-router` (or React Navigation), `expo-camera` (for QR scan), and `@react-native-async-storage/async-storage`, and verify it opens in **Expo Go** on a physical phone.

### 4.4 Day 1 Evening Sync Check
- Pull `main` on both laptops, run `npx prisma db seed`, hit `http://localhost:4000/api/v1/health`, open `http://localhost:3000`, and verify Expo Go boots on phone.

---

## 5. Day 2 — Thu, Dec 17: Auth, Staff PINs, Onboarding & Store Settings

### 5.1 Day 2 Goal (Definition of Done)
- Owner can register/log in, complete onboarding cleanly without false errors, configure hours (including past-midnight) & tax slabs, register a Counter Tablet, and create staff with 4-digit PINs.

### 5.2 Person A Tasks (Backend)
- **Morning:**
  - Build Auth Middleware (`requireOwner`, `requireStaffRole`, `requireRegisteredDevice`, `requireManagerOverride`).
  - Implement `POST /api/v1/auth/owner/register` (creates Owner + blank `restaurants` row + initializes `invoice_sequences` = `0` for `INVOICE` & `CREDIT_NOTE`) and `POST /api/v1/auth/owner/login` (`bcrypt` verify + Bearer JWT; avoid cross-origin cookies if Web & API use different domains).
  - Implement `POST /api/v1/auth/device/register` (creates `registered_devices` row + returns signed `device_secret` sent via `X-Device-Token` header) and `POST /api/v1/auth/staff/pin-switch` (with **5-attempt brute-force lockout**).
  - Implement `POST /api/v1/auth/manager/verify-pin` (issues 2-minute `override_token`).
- **Afternoon:**
  - Implement `GET/PATCH /api/v1/admin/restaurant` (profile, brand color, FY `1–31`, `tax_inclusive_pricing`, `is_paused`, `pause_message`, `auto_approve_followup_rounds`).
  - Implement `PUT /api/v1/admin/hours` (validates multi-shift slots + post-midnight `close_time_minutes` up to `2879`).
  - Implement `GET/POST/PATCH/DELETE /api/v1/admin/tax-slabs` (validates sum of components equals slab rate).
  - Implement `GET/POST/PATCH /api/v1/admin/staff` (create/edit staff, hash 4-digit PIN, assign stations/floors, deactivate).
  - Test all endpoints via Thunder Client/Postman and commit `/docs/api-collection.json`.

### 5.3 Person B Tasks (Frontend)
- **Morning:**
  - Build `/admin/login` and `/admin/register` pages.
  - Build **Onboarding Wizard** (`/admin/onboarding`) with 4 clean steps (Store Info → Hours → Tables → Confirm):
    - **Strict Rule:** Validate fields *only on blur or Next click*—zero red borders on page load!
    - Suppress background dashboard/order polling while `onboarding_completed === false`.
- **Afternoon:**
  - Build `/admin/settings` tabs:
    - **Restaurant Profile & Taxes:** Tax-inclusive toggle, CGST/SGST slab builder, Govt registration numbers.
    - **Operating Hours:** 7-day editor with `"Add Split Shift"`, past-midnight close time support (`+1 day`), and **`Copy Monday to All Days`** button.
    - **Operations & Pause:** Big `"Emergency Pause Orders"` switch + custom message, `"Auto-approve follow-up rounds"` toggle, and **`Register This Device as Counter Tablet`** button.
  - Build `/admin/staff` page: Staff table (clean `Active/Inactive` badge, no duplicate columns), `+ Add Staff` modal (`Name`, `Role`, `4-digit PIN`, `Assigned Station/Tables`).

### 5.4 Day 2 Evening Sync Check
- Create a brand-new Owner account on `/admin/register` → finish onboarding → toggle past-midnight hours → create 1 Waiter & 1 Cook with PINs → refresh page and verify 100% persistence.

---

## 6. Day 3 — Fri, Dec 18: Menu Builder, Table QR Cards & Customer Menu UI

### 6.1 Day 3 Goal (Definition of Done)
- Owner can build a full menu (Groups, Categories, Items, separate Sizes & Add-Ons, Photos) and download Table QR cards; Customer scanning a QR code on a phone sees the live mobile menu and can build a persistent Cart.

### 6.2 Person A Tasks (Backend)
- **Morning:**
  - Build Menu CRUD APIs (`groups`, `categories`, `items`, `modifier-groups`, `modifier-options`, item ↔ modifier linking).
  - Build Table & Floor CRUD APIs (`GET/POST/PATCH /admin/tables`, `POST /admin/tables/:id/regenerate-qr`) generating random 12-char opaque `qr_token`s.
  - Build Cloudinary upload signature endpoint (`POST /api/v1/admin/media/sign`) + `PATCH /api/v1/kds/items/:id/stock`.
- **Afternoon:**
  - Build Public Customer APIs:
    - `GET /api/v1/public/bootstrap` (calculates `is_open_now` accurately from `operating_hours` + `is_paused` in restaurant's timezone—handling past-midnight hours!).
    - `GET /api/v1/public/table/:qr_token` (returns table/floor names + current `session_status` + `requires_join_code`, hiding private guest data).
    - `GET /api/v1/public/menu` with 5-minute in-memory cache + automatic cache invalidation whenever Admin edits menu or Kitchen flips `Sold Out`.

### 6.3 Person B Tasks (Frontend)
- **Morning:**
  - Build `/admin/menu`:
    - Left panel: Kitchen Groups & Drag/Reorder Categories (with optional Category Tax Slab selector).
    - Main panel: Item cards (`Veg`/`Non-Veg` dots spelled `"Non-Veg"`, `Item Code`, `Base Price`, `Countable Stock` vs `Manual Toggle`, `Sold Out` switch, Cloudinary photo uploader).
    - Separate Modals: **`Manage Portion Sizes`** (`VARIANT_SIZE`) and **`Manage Add-Ons`** (`ADD_ON`) with `Min/Max` rules and accurate labels.
  - Build `/admin/tables`:
    - Zone/Floor manager + Table cards (`Table Name`, `Seats`, `QR Token`).
    - Client-side QR generator (`qrcode` npm package) rendering printable Table QR Sticker Cards + Counter Takeaway QR Poster (`Download PNG / Print`).
- **Afternoon:**
  - Build Customer Mode Entry `/` (`I'm at a Table` vs `Takeaway / Pickup`).
  - Build Customer Menu Page shared by `/t/[token]` and `/takeaway`:
    - Store closed/paused **"View-Only" banner** (disables `+ Add` cleanly).
    - Table header badge (`Ordering at Table 5`).
    - Sticky category bar, search box, `Veg Only` / `Bestsellers` filter pills, `Sold Out` gray cards.
    - Dish Customization Bottom Sheet (required radio validation, optional checkboxes, cooking note, live price calculation).
    - Persistent `localStorage` Cart Drawer (`+ / -` per unique `item + options + note` combo, mode-switch guard).

### 6.4 Day 3 Evening Sync Check
- Owner uploads 2 dish photos, adds a Required Size + Optional Add-On, downloads Table 5 QR → scan on phone → customize dish → refresh browser → confirm cart remains intact; toggle `Sold Out` in Admin → refresh menu → verify `Sold Out` appears.

---

## 7. Day 4 — Sat, Dec 19: Checkout, Idempotency & Anti-Prank Approval Gate

### 7.1 Day 4 Goal (Definition of Done)
- Customer can submit Dine-In or Takeaway orders safely; double-tap doesn't create duplicates; first Table 5 order rings a chime on Staff Tablet and waits for Waiter approval before hitting Kitchen; Friend #2 can join Table 5 via 4-digit Join Code.

### 7.2 Person A Tasks (Backend)
- **Morning:**
  - Build `POST /api/v1/orders` inside a strict Prisma transaction:
    - Check `is_open_now` & `is_paused == false` & device not in `blocked_devices`.
    - Check `attempt_id` idempotency (return existing order if duplicate click).
    - Re-fetch all `menu_item` and `modifier_option` prices & `is_in_stock` from DB; reject `409 ITEM_OUT_OF_STOCK` if unavailable; enforce modifier `min_select`/`max_select`.
    - Check rate limit (`max 2` unapproved orders per `device_token`) and `max_unpaid_tab_minor`.
    - Compute subtotal, per-slab tax (Inclusive or Exclusive), and freeze snapshots into `order_items` & `order_item_modifiers`.
    - For `DINE_IN`: If Table is `EMPTY`, create `TableSession (PENDING_OPEN)` + `table_session_participants` (host) + `Order (WAITING_CONFIRMATION)` and return `guest_session_token`. If Table is `OPEN`, verify `join_code` (or handle `start_separate_bill` waiter request) + check `auto_approve_followup_rounds`.
    - For `TAKEAWAY`: Require `customer_name` + `customer_phone`, resolve `restaurant_slug` (or single default restaurant), generate `#T-XXX` token, set `AWAITING_COUNTER_PAYMENT` (with `expires_at`, e.g., 30 mins) or `AWAITING_PAYMENT`.
- **Afternoon:**
  - Build Staff Approval APIs:
    - `POST /api/v1/staff/orders/:id/approve`: Opens `TableSession (OPEN)`, generates random 4-digit `join_code`, sets order `SENT_TO_KITCHEN`, emits Socket.io `kds:ticket_created`.
    - `POST /api/v1/staff/orders/:id/reject`: Sets `REJECTED` (closes `PENDING_OPEN` session), optional `block_device: true` (adds 24h entry to `blocked_devices`).
    - `POST /api/v1/staff/takeaway/:id/confirm-counter-payment`: Marks counter cash/UPI collected and fires to Kitchen!
  - Build `POST /api/v1/public/sessions/join` (verifies 4-digit `join_code` with 5-try brute-force limit, inserts `table_session_participants`, returns `guest_session_token`).
  - Build `POST /api/v1/orders/:id/cancel` (instant cancel if `WAITING_CONFIRMATION` or within 30s Undo deadline; sets `cancel_request_status = 'PENDING'` + alerts Staff if already `COOKING` without overwriting kitchen status).

### 7.3 Person B Tasks (Frontend)
- **Morning:**
  - Build Customer Checkout Review & Submit Flow:
    - Shows server-matched subtotal & tax estimate, disables `Place Order` on click, sends UUID `attempt_id`.
    - Handles `409 ITEM_OUT_OF_STOCK` gracefully (highlights sold-out item inside Cart!).
    - For `TAKEAWAY`: Collects Name + Phone + `Pay at Counter` / `Pay Online (Test)`.
    - Post-submit 30-second **"Undo / Cancel Order"** countdown bar + `"Waiting for staff confirmation..."` screen.
  - Build Friend #2 **Join Code Prompt** when scanning an already-`OPEN` table QR (`Enter 4-digit code` or `Request Separate Bill`).
- **Afternoon:**
  - Build Staff Counter Tablet (`/staff`):
    - **PIN Lock Screen** (`Tap your name + 4-digit PIN`) — unlocks browser Web Audio chime on login!
    - **Live Floor Plan Grid** (colored cards: `Empty`, `Pending Approval` flashing, `Open ₹680`, `Payment Pending`).
    - **Approval & Counter Payment Inbox:** Plays looping audio chime for incoming Table requests; 1-tap **`Approve & Fire`**, **`Reject (Empty Table)`**, **`Reject + Block Device`**, and Takeaway **`Confirm Payment & Fire`**.

### 7.4 Day 4 Evening Sync Check
- Test prank scenario: Scan Table 5 QR → submit order → verify Kitchen sees **0 tickets** while Staff Tablet chimes → Waiter taps `Approve` → Table 5 turns `OPEN` with Join Code → Friend #2 enters Join Code on another phone! Test Takeaway `#T-101` counter payment too.

---

## 8. Day 5 — Sun, Dec 20: Kitchen KDS, Multi-Round Hub & Table Controls

### 8.1 Day 5 Goal (Definition of Done)
- Kitchen Display (`/kds`) receives approved tickets instantaneously with station filters & SLA timers; Waiters can add verbal orders, move/merge tables, and answer `Call Waiter / Water / Bill`; Seated guests see live cooking progress and add Round 2+.

### 8.2 Person A Tasks (Backend)
- **Morning:**
  - Wire **Socket.io Server** (`apps/api/src/sockets`) with room auth:
    - `restaurant:{id}:staff`, `restaurant:{id}:kds`, `session:{session_id}`, `order:{order_id}`.
    - Emit events on approve, item status change, service request, session move/merge, and `menu:stock_changed`.
  - Build KDS APIs:
    - `GET /api/v1/kds/tickets?station_id=...` (returns active tickets + last 20 completed tickets for Recall).
    - `PATCH /api/v1/kds/orders/:id/status` & `PATCH /api/v1/kds/order-items/:id/status` (`SENT_TO_KITCHEN → COOKING → READY → SERVED`, plus `RECALL` back to `COOKING`).
- **Afternoon:**
  - Build `GET /api/v1/sessions/:id` (returns all Rounds, waiter-added items, Join Code, live bill totals).
  - Build `POST /api/v1/sessions/:id/service-request` (`CALL_WAITER`, `WATER_CUTLERY`, `BRING_BILL` with strict **60s per-table cooldown**) + `PATCH /api/v1/staff/service-requests/:id/attend`.
  - Build Staff Table Controls:
    - Verbal Order Entry (`POST /api/v1/orders` with `entered_by_staff_id`, skips approval gate straight to KDS!).
    - `POST /api/v1/staff/sessions/:id/move` (`Table 5 → Table 9`).
    - `POST /api/v1/staff/sessions/merge` (`Table 4 + Table 5` → updates `table_session_tables`).
    - Idle table cron/check flagging unpaid tables open `> 90 minutes`.

### 8.3 Person B Tasks (Frontend)
- **Morning:**
  - Build **Socket.io Client Hook (`useRealtime`)** with automatic **5-second HTTP polling fallback** if WebSocket disconnects + `"Reconnecting..."` indicator.
  - Build **Kitchen Display System (`/kds`)**:
    - Clean dark/high-contrast kitchen layout readable from 3 feet away.
    - Station filter tabs (`All`, `Hot Kitchen`, `Bar & Drinks`, `Bakery`).
    - Ticket cards with bold `TABLE 5 (Round 1)` or `TAKEAWAY #T-101` badge, live ticking elapsed timer (`0–10m` green, `10–20m` amber, `20m+` pulsing red), and bright yellow/red allergy/note callouts.
    - Per-item `Ready / Served` buttons + `Mark Ticket Ready` + `Recall Last Completed` drawer + quick `86 / Sold Out` modal.
- **Afternoon:**
  - Build Customer **Active Table Hub (`/t/[token]`)** & **Takeaway Token Tracker (`/takeaway/order/[id]`)**:
    - Shows Join Code (`4829`), Round 1/2/3 live statuses updating without refresh, running total, **`+ Order More Food`** button, and 3 quick help buttons (`Call Waiter`, `Need Water`, `Bring Bill` with 60s countdown).
  - Upgrade Staff `/staff` Table Detail drawer:
    - View all Rounds, `+ Add Verbal Order` (reuses POS menu picker), `Move Table` modal, `Merge Tables` modal, and Service Alert banner (`"Table 5 needs water [Done]"`).

### 8.4 Day 5 Evening Sync Check
- Run a full live kitchen simulation: Round 1 approved → KDS drinks marked `Ready/Served` while mains stay `Cooking` → Guest taps `Need Water` → Waiter adds `1 Chai` verbally → Guest orders Round 2 → Waiter moves Table 5 to Table 9 → verify zero page reloads needed!

---

## 9. Day 6 — Mon, Dec 21: Billing, Split Payments, Audit Logs & Gap-Free Invoices

### 9.1 Day 6 Goal (Definition of Done)
- Seated guests & staff can lock and pay bills (including Split Cash + UPI), generate gap-free sequential Tax Invoices (`INV-2026-0001`), auto-close/reset tables, print 80mm receipts, and record Manager-PIN-protected Voids, Discounts & Refunds in an immutable Audit Log.

### 9.2 Person A Tasks (Backend)
- **Morning:**
  - Build Billing Lock & Checkout APIs:
    - `POST /api/v1/billing/sessions/:id/start-payment` (row-locks `table_sessions`, sets `PAYMENT_IN_PROGRESS`, blocks new orders).
    - `POST /api/v1/billing/sessions/:id/cancel-payment` (unlocks back to `OPEN` if unpaid).
    - `POST /api/v1/billing/sessions/:id/record-payment`:
      - Inside `prisma.$transaction`: validates payment sum, records 1 or multiple `payments` rows (`CASH`, `UPI_COUNTER_QR`, `CARD_POS_MACHINE`, `ONLINE_TEST`).
      - When `paid_total >= final_total`: locks `invoice_sequences FOR UPDATE`, increments sequence (`INV-2026-0001`), creates immutable `Invoice` with `tax_breakdown_json`, closes `TableSession (PAID_CLOSED)`, expires `join_code`, resets table to `EMPTY`, and emits `session:closed`.
- **Afternoon:**
  - Build Manager-PIN-Protected Accountability APIs (every call verifies `override_token` + mandatory `reason_code` and writes `audit_logs`!):
    - `POST /api/v1/staff/orders/:id/items/:item_id/void` (voids item, adjusts open session total, logs exact `monetary_impact_minor`).
    - `POST /api/v1/staff/sessions/:id/discount` (flat or % discount with Manager PIN + reason).
    - `POST /api/v1/billing/invoices/:id/refund` (creates sequential `CreditNote CN-2026-0001` linked to original invoice, logs audit).
    - `POST /api/v1/staff/sessions/:id/write-off` (closes walk-out unpaid table cleanly with audit log).
  - Build `POST /api/v1/public/invoices/:id/feedback` (optional receipt contact + 1–5 star rating).

### 9.3 Person B Tasks (Frontend)
- **Morning:**
  - Build Customer **Final Bill & Payment Screen**:
    - Clear itemized bill across all rounds + waiter items + discounts + CGST/SGST tax breakdown.
    - Equal-split helper calculator (`Split among N friends`).
    - `Pay Online (Test Mode)` button & `Pay Cash / Card at Table` button (pings Staff Tablet `"Table 5 ready to pay ₹1,450"`).
  - Build Customer **Thank You & Receipt Screen**: shows `INV-2026-XXXX`, optional Email/Phone receipt input, and 1–5 star meal rating widget.
- **Afternoon:**
  - Build Staff **Split Payment & Billing Drawer** on `/staff`:
    - Add multiple payment rows (`₹500 Cash` + `₹950 UPI`) showing remaining balance `₹0` live.
    - Build **80mm Thermal Receipt CSS Print View** (`@media print` clean black/white layout with GST/FSSAI numbers, itemized tax table, and Invoice #).
    - Build **Manager Override PIN Modal** triggered whenever staff click `Void Item`, `Apply Discount`, `Approve Cooking Cancel`, or `Issue Refund` (forces picking a Reason + Note!).

### 9.4 Day 6 Evening Sync Check
- Test `PAYMENT_IN_PROGRESS` lock (try placing Round 3 from Friend #2's phone while Friend #1 is on Pay screen → blocked!). Complete Split Payment (`Cash + UPI`) → print preview 80mm receipt → confirm Table 5 immediately resets to `EMPTY` for the next guest.

---

## 10. Day 7 — Tue, Dec 22: Customer Mobile App (Expo) & Automated API Tests

### 10.1 Day 7 Goal (Definition of Done)
- Customer Mobile App (`apps/mobile` via Expo) works end-to-end against the exact same backend APIs (QR Scan + Takeaway + Menu + Cart + Active Table Hub + Bill); Backend has passing automated Vitest safety tests on money, tax, idempotency, and invoices.

### 10.2 Person A Tasks (Backend — Stock Layer 1, Reports & Automated Tests)
- **Morning:**
  - Implement **Layer 1 Countable Stock** inside `POST /orders` & `POST /staff/orders/:id/approve`:
    - Conditional atomic decrement (`stock_count = stock_count - qty WHERE stock_count >= qty`).
    - Auto-flip `is_in_stock = false` when `stock_count === 0` and emit `menu:stock_changed`.
    - Restore `stock_count` automatically if cancelled/rejected before cooking.
  - Build Reporting APIs:
    - `GET /api/v1/reports/daily-closing` (Cash vs UPI vs Card, Credit Notes/Refunds, Tax summary, and `Items to Review` anomaly check).
    - `GET /api/v1/reports/sales` (Top 5 selling dishes, Dine-In vs Takeaway split).
    - `GET /api/v1/reports/audit-voids` (Every void, discount, post-KOT cancellation, and refund with Staff + Manager + Reason + ₹ Value).
    - `GET /api/v1/reports/history` (Filterable by Invoice/Order ID, Payment Method, Staff, Customer Phone + CSV/Excel export).
- **Afternoon:**
  - Write **Vitest + Supertest Automated Test Suite** (`apps/api/tests`):
    - Unit tests: Inclusive vs. Exclusive tax math, odd-paise rounding, State Machine guard rejections.
    - Integration tests: Price tampering attempt (`400`/`200` uses DB price), 5x concurrent `attempt_id` duplicate submission (only 1 order!), 10x concurrent `record-payment` calls (zero gaps in `INV-0001..INV-0010`), countable stock race condition (2 users buying last 1 Coke).

### 10.3 Person B Tasks (Mobile App — `apps/mobile` via Expo)
- **Scope Guard Note:** Building a complete Expo app in 1 day is aggressive—if Day 6 slipped at all, activate **Fallback Cut 4 (Section 14)** immediately (ship Mobile Web as an installable PWA for Dec 25 and move `apps/mobile` to Week 2) so core Dine-In/KDS/Billing quality stays 100%.
- **Morning:**
  - Build Expo Navigation & Storage (`AsyncStorage` wrapper matching Web cart & `device_token` behavior):
    - **Mode Entry Screen:** `Scan Table QR` | `Takeaway / Self-Pickup`.
    - **In-App QR Camera Scanner (`expo-camera`):** Reads `https://.../t/[token]` and extracts `token` directly.
    - **Mobile Menu Screen:** Uses `GET /api/v1/public/menu` + `packages/shared` money formatter; sticky categories, `Veg Only` toggle, `Sold Out` state.
- **Afternoon:**
  - Build Remaining Mobile App Screens:
    - **Customization Bottom Sheet:** Required options, optional add-ons, cooking note.
    - **Cart & Checkout Screen:** Local cart persistence, Takeaway Name/Phone, `Place Order` with `attempt_id`.
    - **Active Table Hub / Takeaway Token Tracker:** Live Socket.io updates (+ 5s polling fallback), Join Code display/prompt, `Call Waiter / Water / Bill`, Final Bill view & Feedback rating.
  - Test everything live on a real Android/iOS phone via **Expo Go** connected to Person A's local API IP.

### 10.4 Day 7 Evening Sync Check
- Run `npm test` in `apps/api` (all Vitest tests green). Place a Dine-In order from **Expo Go Mobile App** on Phone 1, join the same table from **Chrome Mobile Web** on Phone 2 using the Join Code, and verify both sync live with Kitchen KDS!

---

## 11. Day 8 — Wed, Dec 23: Owner Dashboard, Attendance, Cash Drawer & Polish

### 11.1 Day 8 Goal (Definition of Done)
- Out-of-town Owner has a complete Admin Portal (Live Dashboard, Tablet-Locked Staff Attendance, Cash Drawer Reconciliation, Reports & History); all screens are responsive on `390px` mobile and `1280×720` laptop; **Feature Freeze begins tonight!**

### 11.2 Person A Tasks (Backend — Attendance, Cash Drawer & Razorpay/Stripe Test Mode)
- **Morning:**
  - Build **Tablet-Locked Staff Attendance APIs**:
    - `PUT /api/v1/admin/staff/:id/shifts` (weekly shift roster).
    - `POST /api/v1/attendance/clock-in` & `clock-out`: **Strictly requires valid `COUNTER_TABLET` `device_secret`** (`403 Forbidden` from personal phones!). Verifies Staff PIN, compares against shift start (`<= 15m` = `PRESENT`, `> 15m` = `LATE`), accepts optional Cloudinary check-in snapshot URL.
    - `GET /api/v1/admin/attendance?date=YYYY-MM-DD` (computes `ABSENT` if 30m past shift start with no clock-in + summary counts).
  - Build **Cash Drawer Shift APIs**:
    - `POST /api/v1/cash-drawer/open` (`opening_float_minor`).
    - `POST /api/v1/cash-drawer/movement` (`PAY_IN` / `PETTY_CASH_PAY_OUT` + reason).
    - `POST /api/v1/cash-drawer/close` (calculates `expected_cash = opening_float + cash_sales - cash_refunds + net_movements`, stores `actual_counted_cash`, computes `variance_minor`).
- **Afternoon:**
  - *(Optional/Stretch if ahead:)* Add Razorpay/Stripe Sandbox order creation + signed `POST /api/v1/webhooks/payments` verification for online payments.
  - Review & tighten all API error codes, CORS headers, and rate limits.
  - Prepare production hosting accounts (`Neon`/`Supabase` Postgres, `Railway`/`Render` API, `Cloudinary`).

### 11.3 Person B Tasks (Frontend — Owner Portal, Attendance, Cash Drawer & UI Polish)
- **Morning:**
  - Build `/admin/dashboard`:
    - Today's Total Sales (`Cash` vs `Digital` split cards), Active Tables count, Pending Approvals, Top 5 Items, Low/Zero Countable Stock alerts, Today's Attendance Summary (`Present / Late / Absent`), and Red-Flag Audit count (`Voids / Discounts / Refunds`).
  - Build `/admin/attendance`: Date picker + Staff status table + Shift Editor modal.
  - Build `/admin/reports` (`Daily Closing`, `Sales`, `Audit & Voids`, `Tax & Invoices` with helpful `(i)` tooltips!) and `/admin/history` (scrollable filter popover with Payment Method, Staff, Customer Phone + Excel/CSV export disabled when 0 rows).
- **Afternoon:**
  - Add **Staff Clock-In / Clock-Out** tab + **Cash Drawer Open / Petty Cash / Close Shift** drawer inside `/staff` Counter Tablet.
  - **Mobile & Laptop Polish Pass:** Test every single page at `390×844` (mobile) and `1280×720` (laptop) to verify zero horizontal tab overflow, zero clipped sidebars, and zero spelling/copy typos (`Non-Veg`, `Trial`).

### 11.4 Day 8 Evening Sync Check (HARD FEATURE FREEZE!)
- Clock in a Waiter on the registered Counter Tablet (succeeds) and try hitting Clock-In from a normal incognito browser (fails `403`). Close a Cash Drawer shift and verify `Daily Closing` math matches exact Cash + UPI sales. **Lock new feature coding at 7:00 PM.**

---

## 12. Day 9 — Thu, Dec 24: Full Integration & 40-Case Bug Bash

### 12.1 Day 9 Goal (Definition of Done)
- Complete 100% of the end-to-end test scenarios below on real devices (phones + laptops) under normal and slow Wi-Fi conditions, fixing every blocking bug before deployment.

### 12.2 Morning + Afternoon Bug Bash Checklist (Run Together!)
- **Setup & Settings Tests:**
  - `[ ]` **B01:** Fresh Owner signup → Onboarding shows 0 premature red errors and 0 `403/500` console errors.
  - `[ ]` **B02:** Past-midnight hours (`11:00 AM – 02:00 AM`) save and keep store open at `01:15 AM`.
  - `[ ]` **B03:** Toggle `Emergency Pause` ON → customer QR shows `"View-Only"` banner; toggle OFF → ordering resumes immediately.
  - `[ ]` **B04:** Upload menu dish photo (`< 2 MB`), add required `Size` + optional `Add-On`, download Table 5 QR PDF/PNG.
- **Customer QR & Table Security Tests:**
  - `[ ]` **B05:** Scan Table 5 QR on Android Chrome & iOS Safari → loads in `< 3s` with zero signup wall.
  - `[ ]` **B06:** Add `Burger (No Onion)` + `Burger (Extra Cheese)` → stay 2 separate lines in Cart; refresh browser → Cart survives.
  - `[ ]` **B07:** Double-tap `Place Order` on throttled 3G → creates **exactly 1** order (`attempt_id` works).
  - `[ ]` **B08:** Send tampered price (`₹1`) in browser DevTools → server bills real catalog price.
  - `[ ]` **B09:** Empty-table order does **not** appear on Kitchen `/kds` until Staff taps `Approve`.
  - `[ ]` **B10:** Staff taps `Reject (Table Empty) + Block Device` → same phone blocked from spamming Table 5.
  - `[ ]` **B11:** Friend #2 scans open Table 5 QR → prompted for 4-digit Join Code → wrong code fails, right code joins live Table 5 Hub.
- **KDS, Multi-Round & Table Operations Tests:**
  - `[ ]` **B12:** Approved Round 1 splits cleanly by Kitchen Station (`Bar` vs `Hot Kitchen`) with highlighted allergy note (`NO PEANUTS`).
  - `[ ]` **B13:** Mark drink `Ready/Served` while main dish remains `Cooking`.
  - `[ ]` **B14:** Click `Recall` in KDS Completed drawer → restores ticket with original timer.
  - `[ ]` **B15:** Guest taps `Need Water` → Staff Tablet alerts; tapping again within 60s blocked cleanly.
  - `[ ]` **B16:** Waiter adds `1 Masala Chai` verbally → appears on KDS and customer's live phone bill.
  - `[ ]` **B17:** Waiter clicks `Move Table (5 → 9)` → session & bill move cleanly; Table 5 becomes `EMPTY`.
  - `[ ]` **B18:** Waiter clicks `Merge Tables (4 + 5)` → scanning Table 4 or 5 opens same shared bill.
  - `[ ]` **B19:** Customer cancels unapproved order (instant) vs requests cancel during `Cooking` (Manager check).
  - `[ ]` **B20:** Kitchen marks 1 item `Sold Out` → open customer screens immediately gray it out via Socket.io.
- **Billing, Split Payments, Audit & Takeaway Tests:**
  - `[ ]` **B21:** Tap `Pay Bill` on Phone 1 → Phone 2 at same table is blocked (`PAYMENT_IN_PROGRESS`) from adding Round 3.
  - `[ ]` **B22:** Record Split Payment (`₹500 Cash + ₹950 UPI`) → generates sequential `INV-2026-0001`, auto-closes session, resets Table to `EMPTY`.
  - `[ ]` **B23:** Print preview 80mm thermal receipt → clean alignment, GST/FSSAI numbers, CGST/SGST breakdown.
  - `[ ]` **B24:** Reject prank order #2 and cancel order #3 before billing → verify next paid order gets `INV-2026-0002` (zero sequence gap!).
  - `[ ]` **B25:** Void served item + apply manual discount → blocked without Manager PIN + Reason; appears in Audit Log with exact ₹ impact.
  - `[ ]` **B26:** Issue partial Refund → generates sequential `CN-2026-0001` linked to invoice; updates Daily Closing net sales.
  - `[ ]` **B27:** Takeaway order `#T-101` (`Pay at Counter`) stays paused until Cashier confirms payment, then fires to KDS.
- **Mobile App, Stock, Attendance & UI Tests:**
  - `[ ]` **B28:** Expo Mobile App scans Table QR, places order, tracks live updates, and matches Web behavior 100%.
  - `[ ]` **B29:** Buy last `Coke Can` (`stock_count: 1 → 0`) → auto-flips `Sold Out`; cancel before cooking → flips back to `1`.
  - `[ ]` **B30:** Staff Clock-In succeeds on Counter Tablet (records `Present`/`Late`) and returns `403` from external phone.
  - `[ ]` **B31:** Open Cash Drawer (`₹2,000`), record `-₹200` petty cash ice purchase, close drawer → exact expected cash math matches.
  - `[ ]` **B32:** Sidebar at `1280×720` and filter bars at `390×844` have zero clipping or horizontal overflow.

### 12.3 Evening (04:00 PM – 07:00 PM): Bug Fix Blitz
- Fix every failed checkbox (`[ ]`) from B01–B32, commit fixes to `main`, and re-test failed items only.

---

## 13. Day 10 — Fri, Dec 25: Production Deployment & Live Demo Rehearsal

### 13.1 Morning (09:30 AM – 01:30 PM): Production Deployment
- **Person A (Database & Backend):**
  - Create production PostgreSQL on **Neon** or **Supabase**; enable automated backups.
  - Run `npx prisma migrate deploy` against production DB.
  - Deploy `apps/api` to **Railway** or **Render** with all production `.env` secrets (`JWT_SECRET`, `DEVICE_TOKEN_SECRET`, Cloudinary, `CORS_ORIGIN`).
  - Run production seed script (`1` clean demo restaurant, `6` tables, `15` well-photographed dishes, `4` staff accounts with known demo PINs).
  - Verify `https://api.yourapp.com/api/v1/health` and Socket.io WSS connection work over HTTPS.
- **Person B (Web & Mobile Build):**
  - Deploy `apps/web` to **Vercel** pointing `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SOCKET_URL` to live Railway/Render API.
  - Verify CORS works cleanly between Vercel domain and Railway/Render API.
  - Run `eas build -p android --profile preview` (in `apps/mobile`) to generate a shareable Android `.apk` installer (takes ~15 mins) + verify **Expo Go** connected to live production API.
  - Download and print **4 real Table QR stickers** + **1 Takeaway QR poster** from the live `/admin/tables` page!

### 13.2 Afternoon (02:30 PM – 05:00 PM): Final Live Rehearsal & Handoff
- **Test with Physical Printed QR Papers (Zero Localhost!):**
  - Laptop 1 = Staff Counter Tablet (`/staff` registered + Sound Chimes ON + Cash Drawer Opened + Waiter Clocked In).
  - Laptop 2 / iPad = Kitchen Display (`/kds` showing Kitchen & Bar stations).
  - Phone 1 (Android Chrome) = Guest 1 scans printed Table 1 QR → orders Round 1.
  - Phone 2 (Expo Mobile App) = Guest 2 enters Join Code → orders Round 2 + taps `Need Water`.
  - Staff Tablet approves Round 1, marks Water done, KDS cooks & bumps `Ready → Served`, Cashier takes Split Cash + UPI payment, prints 80mm receipt, and verifies Owner Portal (`/admin/dashboard` & `/admin/reports`) shows exact live figures!
- **Deliverables Ready on Dec 25:**
  - Live Customer + Staff + KDS + Owner Web URL
  - Installable Android `.apk` (plus Expo Go QR)
  - GitHub Repository with `PRD.md`, `TRD.md`, `EXECUTION_PLAN.md`, passing tests, and `.env.example`.

---

## 14. Emergency Fallback Plan (If Behind Schedule)

If you hit unexpected bugs and fall behind around **Dec 21–23**, follow these **pre-approved safe cuts** in order—so you **never** miss Dec 25 with a broken half-finished app:

- **Fallback Cut 1 (Saves ~1 Day):** Skip Cash Drawer Petty Cash movements (`PAY_IN / PAY_OUT`); keep simple `Opening Float + Cash Sales` summary.
- **Fallback Cut 2 (Saves ~1 Day):** Skip Online Payment Gateway Sandbox modal; keep `DINE_IN` Pay Cash/UPI at Counter (recorded by Staff) + `TAKEAWAY` Pay at Counter (`#T-101`).
- **Fallback Cut 3 (Saves ~1 Day):** Skip Staff Attendance camera photo upload; keep Tablet-Locked PIN Clock-In/Out only.
- **Fallback Cut 4 (Saves ~1.5 Days):** If `apps/mobile` (Expo) isn't finished by Dec 23 morning, ship the **Customer Mobile Web (`/t/[token]` & `/takeaway`) as an installable PWA** (`manifest.json` + App Icon) on Dec 25, and finish the native Expo wrapper in Week 2—remember, 90% of dine-in QR users use Mobile Web anyway!
- **Never Cut These (Core Value):**
  - Table QR Ordering, Anti-Prank Human Approval Gate, Kitchen KDS, Multi-Round Open Tab, Split Cash/UPI Recording, Sequential Invoice Numbers, and Manager-PIN Audit Log!

---

## 15. Daily Handoff Contracts & Sync Playbook (Day 1 – Day 8)

### 15.1 Exact Morning & Evening Handoff Rules
- **Rule 1:** Person A never marks a backend task `"Done"` until it has been tested via Thunder Client / Postman and committed to `main` (or pushed with a sample curl/JSON snippet).
- **Rule 2:** Person B never edits files inside `apps/api/**`—if an API returns a wrong field or missing status, Person B drops the exact JSON mismatch in team chat and continues UI work with a mock override until Person A patches it.
- **Rule 3:** Every evening at `06:00 PM`, both developers pull `main`, run `npm run typecheck`, and verify the app still boots before logging off.

### 15.2 Day-by-Day Technical Handoff Checklists
- **End of Day 1 Handoff (`Dec 16`):**
  - Person A hands over: Working PostgreSQL URL, `npx prisma db seed` command, `packages/shared` exports (`formatMoney`, `OrderStatus`, `TableSessionStatus`, Zod schemas), and `GET /api/v1/health`.
  - Person B hands over: Bootable Next.js `/admin`, `/staff`, `/kds`, `/t/demo` shells + Expo Go running on physical phone.
- **End of Day 2 Handoff (`Dec 17`):**
  - Person A hands over: Working Owner Register/Login, `POST /auth/device/register`, `POST /auth/staff/pin-switch`, `PATCH /admin/restaurant`, `PUT /admin/hours`, `tax-slabs`, `admin/staff`.
  - Person B confirms: Owner can sign up, complete onboarding with 0 red mount errors, save past-midnight hours, register Counter Tablet, and create 2 staff PINs.
- **End of Day 3 Handoff (`Dec 18`):**
  - Person A hands over: Menu/Modifier CRUD, `POST /admin/tables` (generating opaque `qr_token`), Cloudinary signed upload, `GET /public/bootstrap`, `GET /public/table/:token`, `GET /public/menu`.
  - Person B confirms: Admin Menu Builder & QR PNG/PDF download work; Customer QR page shows View-Only mode when paused, searches dishes, validates required Sizes, and saves Cart across refresh.
- **End of Day 4 Handoff (`Dec 19`):**
  - Person A hands over: `POST /orders` (idempotent + server-priced), `POST /staff/orders/:id/approve` & `reject`, `POST /public/sessions/join`, `POST /orders/:id/cancel`, `POST /staff/takeaway/:id/confirm-counter-payment`.
  - Person B confirms: Staff Tablet unlocks sound on PIN login, chimes on Round 1, blocks pranks when rejected, generates 4-digit Join Code on approve, and lets Friend #2 join Table 5.
- **End of Day 5 Handoff (`Dec 20`):**
  - Person A hands over: Socket.io live room broadcasts, `GET /kds/tickets`, `PATCH /kds/.../status` (+ `RECALL`), `POST /sessions/:id/service-request` (60s cooldown), `move` & `merge` table endpoints, verbal order support.
  - Person B confirms: Kitchen `/kds` updates live without F5, filters by station, turns SLA timers amber/red, recalls accidentally bumped tickets, and Active Table Hub updates live for guests.
- **End of Day 6 Handoff (`Dec 21`):**
  - Person A hands over: `start-payment` (`PAYMENT_IN_PROGRESS` lock), `record-payment` (Split Cash+UPI + row-locked `INV-` generator + auto-reset table), Manager-PIN `void`/`discount`/`credit_notes` + `audit_logs`, `feedback` endpoint.
  - Person B confirms: Customer Pay screen locks table, Cashier split-pays bill, 80mm thermal CSS receipt prints cleanly, Manager PIN is enforced on voids/discounts, and Table 5 resets to `EMPTY`.
- **End of Day 7 Handoff (`Dec 22`):**
  - Person A hands over: Layer 1 countable stock deduction + auto-`Sold Out`, `reports/daily-closing`, `reports/sales`, `reports/audit-voids`, `reports/history` + CSV/Excel export, and green `npm test` Vitest suite.
  - Person B confirms: `apps/mobile` Expo app scans real Table QR via camera, browses menu, adds to `AsyncStorage` cart, places order, tracks live updates, and views final bill.
- **End of Day 8 Handoff (`Dec 23`):**
  - Person A hands over: Tablet-locked `attendance/clock-in` & `clock-out`, `admin/attendance`, `cash-drawer/open|movement|close`, and production `.env` secrets checklist.
  - Person B confirms: Owner Dashboard, Attendance table, Cash Drawer reconciliation, Reports/History filters, and `390px` mobile / `1280×720` laptop layouts are clean with zero clipping.

---

## 16. Beginner Git & Common Bug Troubleshooting Playbook

### 16.1 Safe Daily Git Commands (Copy-Paste Routine)
- **Start of Morning (Before Writing Any Code):**
  - Switch to main and pull teammate's latest code: `git checkout main` → `git pull origin main`.
  - Install any new packages your teammate added: `npm install`.
  - If Person A changed `schema.prisma`, Person A tells Person B to run: `npx prisma generate` (and `npx prisma migrate dev` on local DB).
  - Create today's branch: `git checkout -b feat/ui-day4-checkout`.
- **End of Session (Before Merging):**
  - Check changed files: `git status` (never commit `.env`, `node_modules/`, or `dist/`!).
  - Run TypeScript check: `npm run typecheck`.
  - Stage & commit small logical chunks: `git add apps/web` → `git commit -m "feat(web): add staff approval queue and chime"`.
  - Push branch: `git push -u origin feat/ui-day4-checkout` → merge cleanly into `main`.

### 16.2 Most Common Beginner Bugs & Instant Fixes
- **Bug 1 — "Expo Mobile App Can't Reach `localhost:4000` on My Phone!":**
  - *Why:* On a real phone, `localhost` means *the phone itself*, not your laptop!
  - *Fix:* Run `ipconfig` (Windows) / `ifconfig` (Mac) to find your laptop's Wi-Fi IP (e.g., `192.168.1.15`) and set `EXPO_PUBLIC_API_URL=http://192.168.1.15:4000` (with both laptop and phone on the same Wi-Fi, allowing port `4000` in Windows Firewall).
- **Bug 2 — "Web Browser Throws CORS Error When Calling Backend!":**
  - *Why:* `apps/web` (`localhost:3000`) and `apps/api` (`localhost:4000`) run on different ports.
  - *Fix:* In `apps/api`, configure `cors({ origin: process.env.CORS_ORIGIN, credentials: true })` and make sure `CORS_ORIGIN` has **no trailing slash** (`http://localhost:3000`, NOT `http://localhost:3000/`).
- **Bug 3 — "Staff Tablet Sound Chime Doesn't Play When New Order Arrives!":**
  - *Why:* Chrome/Safari block audio unless triggered after a user click.
  - *Fix:* Play a silent `0.1s` audio unlock inside the Waiter's **`PIN Login` button `onClick`** handler so the browser marks audio as user-approved for the rest of the shift.
- **Bug 4 — "Prices Look Like `14950` Instead of `₹149.50` on One Screen!":**
  - *Why:* Someone forgot to wrap a DB minor-unit integer in `formatMoney()`.
  - *Fix:* Never divide by `100` manually in JSX; always import `formatMoney(value, currency)` from `@food-platform/shared`.
- **Bug 5 — "Prisma Says Column Does Not Exist After Pulling `main`!":**
  - *Why:* Person A updated `schema.prisma`, and Person B pulled without updating local DB/client.
  - *Fix:* Run `npx prisma migrate dev` and `npx prisma generate` inside `apps/api`, then restart the dev server.

---

## 17. Day 10 Live Demo Script (5-Minute Presentation Choreography)

### 17.1 Devices & Props Needed Before Starting
- **Laptop 1 (Person A operates):** Split screen showing **Kitchen Display (`/kds`)** + **Owner Admin Portal (`/admin/dashboard`)**.
- **Tablet / Laptop 2 (Person B operates):** **Staff Counter Tablet (`/staff`)** with speakers ON, Counter Tablet registered, Waiter clocked in, and Cash Drawer opened (`₹2,000`).
- **Phone 1 (Customer Browser):** Mobile Chrome/Safari camera ready to scan printed **Table 1 QR**.
- **Phone 2 (Customer Expo App):** Expo Mobile App open for Friend #2 / Takeaway demo.
- **Printed Props:** 2 laminated/paper Table QR stickers (`Table 1`, `Table 2`) + 1 Takeaway QR sheet.

### 17.2 Exact 5-Minute Walkthrough Flow
- **Minute 0:00 – 0:45 (Zero-Friction QR Entry & Prank Protection):**
  - Scan Table 1 QR on Phone 1 → opens in `< 2s` with zero signup; add `Paneer Tikka (Full + Extra Mint)` with note `"No peanuts"` → tap `Place Order`.
  - Show Laptop 1 (`/kds`) has **0 tickets** (proving pranksters can't hit the kitchen!), while Tablet 2 (`/staff`) rings loudly with `TABLE 1 REQUEST`.
  - Person B glances up, taps `Approve` → Table 1 opens with Join Code (say `4829`) and ticket immediately pops onto `/kds` with highlighted yellow `"NO PEANUTS"` note!
- **Minute 0:45 – 1:45 (Multi-Phone Group Dining & Kitchen Flow):**
  - Phone 2 (Expo Mobile App) scans Table 1 QR → enters Join Code `4829` → adds `2x Lime Soda` (Round 2) → taps `Need Water`.
  - Person A taps `Ready → Served` on `/kds` for Lime Soda while Paneer Tikka continues cooking; Person B clears `Need Water` alert on `/staff`.
- **Minute 1:45 – 2:45 (Waiter Flexibility & Anti-Theft Audit):**
  - Person B adds `1x Masala Chai` verbally onto Table 1 and demonstrates `Move Table (1 → 2)`—Phone 1 & 2 update live to Table 2!
  - Person B attempts to void an item → prompts for **Manager PIN + Reason**, then logs it permanently.
- **Minute 2:45 – 3:45 (Payment Lock, Split Pay & Gap-Free Invoice):**
  - Phone 1 taps `View & Pay Bill` → show Phone 2 is safely blocked from adding items mid-payment.
  - Person B records Split Payment (`₹200 Cash + Remaining UPI`) → system issues `INV-2026-0001`, prints clean 80mm receipt view, and resets Table 2 back to `EMPTY` automatically!
- **Minute 3:45 – 5:00 (Out-of-Town Owner Control & Takeaway):**
  - Switch to Owner Portal (`/admin/dashboard`, `/admin/attendance`, `/admin/reports`) showing: exact Cash Drawer total (`₹2,000 + ₹200`), Staff attendance timestamp, Audit Log showing exact ₹ void impact, and `Sold Out` countable stock update!
- **Backup Plan if Venue Wi-Fi Fails:** Have a phone mobile hotspot pre-configured on both laptops and phones so switching takes `< 20 seconds`.

---

## 18. Post-Dec 25 Continuation Roadmap (Weeks 2–4)

Once your Dec 25 MVP is live and battle-tested, continue in 3 clean weekly sprints:

- **Week 2 (Milestone 2 Upgrade — Live Online Payments & Polish):**
  - Complete live Razorpay/Stripe merchant KYC and enable real UPI/Card checkout on Table Pay and Takeaway via signed webhooks (`POST /api/v1/webhooks/payments`).
  - Add Thermal Print Bridge (`.exe`/`.dmg`) only if the restaurant demands 1-click silent kitchen paper chits without browser print dialogs.
- **Week 3 (Milestone 3 — Full Layer 2 Ingredient & Recipe Inventory):**
  - Person A builds base-unit conversions (`kg ↔ g`, `L ↔ ml`), `purchases` + `inventory_batches` FIFO expiry, `recipes` for dishes + add-ons + sub-recipes, and `stock_movements` wastage/audit ledger.
  - Person B builds `/admin/inventory/*` screens and adds Dish Food-Cost (`COGS`) & Profit Margin columns to Menu Analysis reports.
- **Week 4 (Milestone 4 — Stage 6 Order From Home & Home Delivery):**
  - Person A adds `customers` (Phone OTP login), `customer_addresses` (radius geofence + distance fee), COD fraud caps, and `delivery_assignments`.
  - Person B adds Home Delivery address picker + distance checker to Web & Expo App, Delivery Dispatch board on `/staff`, and lightweight Rider tab inside Expo App (`Accept → Live GPS → Delivery OTP`).
