# Technical Requirements Document (TRD)
# Cross-Platform In-Restaurant Food Ordering & Management Platform

- **Document Version:** 1.0
- **Date:** December 16, 2026
- **Companion Document:** [PRD.md](./PRD.md)
- **Target Scope:** Single-Restaurant MVP First (Extensible to Home Delivery & Multi-Branch Without Rewrites)
- **Target Audience:** Beginner / Solo Developer / Intern implementing Backend, Database, Web, and Mobile App
- **Document Style:** Plain-English, Bullet-Point Technical Blueprint

---

## Table of Contents
- [1. Technical Objectives & Guiding Principles](#1-technical-objectives--guiding-principles)
- [2. Recommended Beginner-Friendly Tech Stack](#2-recommended-beginner-friendly-tech-stack)
- [3. High-Level System Architecture](#3-high-level-system-architecture)
- [4. Monorepo Project & Folder Structure](#4-monorepo-project--folder-structure)
- [5. Complete Relational Database Schema](#5-complete-relational-database-schema)
- [6. State Machines & Concurrency Control](#6-state-machines--concurrency-control)
- [7. REST API Specification (Core Endpoints)](#7-rest-api-specification-core-endpoints)
- [8. Real-Time Updates (WebSockets + Polling Fallback)](#8-real-time-updates-websockets--polling-fallback)
- [9. Authentication, RBAC & Anti-Prank Security](#9-authentication-rbac--anti-prank-security)
- [10. Money Math, Tax Engine, Invoices & Printing](#10-money-math-tax-engine-invoices--printing)
- [11. Media Storage, Caching & Performance](#11-media-storage-caching--performance)
- [12. Error Handling, Logging & UI Validation Rules](#12-error-handling-logging--ui-validation-rules)
- [13. Automated Testing & QA Strategy](#13-automated-testing--qa-strategy)
- [14. Environments, Deployment & 10-Step Build Order](#14-environments-deployment--10-step-build-order)
- [15. Exact API Request & Response Contracts (Reference Payloads)](#15-exact-api-request--response-contracts-reference-payloads)
- [16. Database Indexing & Query Performance Rules](#16-database-indexing--query-performance-rules)
- [17. Payment Gateway Webhook & Refund Lifecycle](#17-payment-gateway-webhook--refund-lifecycle)
- [18. Cross-Platform Implementation Notes & Stage 6 Hooks](#18-cross-platform-implementation-notes--stage-6-hooks)

---

## 1. Technical Objectives & Guiding Principles

### 1.1 Core Engineering Philosophy
- **One Language Everywhere:** Use **TypeScript** across Backend, Website, Admin/KDS, and Mobile App so a beginner only needs to master one programming language and can share types directly.
- **Dumb Clients, Smart Backend:** Never trust prices, taxes, stock counts, or permissions coming from a browser or mobile phone; enforce 100% of business rules inside the Backend API.
- **SQL Over NoSQL for Food & Money:** Restaurant menus, modifier rules, split payments, sequential invoices, and recipe deductions require strict relationships and ACID database transactions—PostgreSQL is far safer and cleaner here than document stores.
- **Auditability by Design:** Never hard-delete orders, bills, or stock logs; record immutable ledger rows so every rupee and every gram of inventory is traceable.
- **Graceful Degradation on Restaurant Wi-Fi:** Combine WebSockets with automatic HTTP polling fallback, idempotent checkout keys, and local cart persistence so flaky Wi-Fi never creates double orders or lost carts.

---

## 2. Recommended Beginner-Friendly Tech Stack

### 2.1 Core Stack Table
| Layer | Chosen Tool | Why It Fits a Beginner & This Project |
| :--- | :--- | :--- |
| **Language** | **TypeScript** | Catches typos/bugs before running code; shared across Web, Mobile, and Backend. |
| **Customer & Admin Web** | **Next.js (App Router) + Tailwind CSS** | Fast mobile-first QR pages (SSR/fast load), built-in routing for `/t/[token]`, `/staff`, `/kds`, `/admin`. |
| **Customer Mobile App** | **React Native with Expo** | Uses the exact same React/TypeScript skills as Next.js; generates Android APK & iOS builds easily. |
| **Backend API Server** | **Node.js + Express (or Fastify)** | Simple, massive community support, easy to integrate Socket.io, Prisma, and payment webhooks. |
| **Real-Time Layer** | **Socket.io** (+ HTTP Polling Fallback) | Easiest beginner-friendly WebSocket library with built-in rooms and automatic reconnect. |
| **Database** | **PostgreSQL** | Rock-solid relational database supporting row locking, transactions, and numeric accuracy. |
| **Database ORM** | **Prisma ORM** | Generates readable TypeScript queries (`prisma.order.create(...)`), auto-handles migrations cleanly. |
| **Validation** | **Zod** | Define validation rules once in `packages/shared` and reuse on Frontend forms AND Backend APIs. |
| **Media Storage** | **Cloudinary** (or **Cloudflare R2 / S3**) | Free starter tier, automatic image resizing/WebP compression, returns clean CDN URLs. |
| **Payments** | **Razorpay** (India) or **Stripe** (Global) | Official test/sandbox mode, UPI + Cards support, reliable signed webhooks. |
| **Testing** | **Vitest + Supertest + Playwright** | Fast unit tests (tax/money math), API tests, and real browser E2E tests. |

### 2.2 Why a Separate `apps/api` Backend Instead of Next.js API Routes Alone?
- **Persistent WebSocket Connections:** Serverless Next.js API routes (e.g., on Vercel) drop long-lived WebSocket connections; a standalone `apps/api` Node server keeps KDS and Staff Tablets connected live 24/7.
- **Clean Multi-Client Support:** Customer Web, Customer Mobile App (Expo), Staff Tablet, and Kitchen KDS all talk to one identical REST + WebSocket backend URL (`https://api.yourrestaurant.com`).
- **Background Jobs:** Running idle-table timers (`90-minute alert`) and absent-staff checks is trivial in an always-on Node backend.

---

## 3. High-Level System Architecture

### 3.1 System Topology Diagram
```text
+--------------------+   +--------------------+   +--------------------+   +--------------------+
| Customer Mobile Web|   | Customer Mobile App|   | Staff / Counter    |   | Kitchen Display    |
| (QR Scan Browser)  |   | (Expo iOS/Android) |   | Tablet (Web/PWA)   |   | System (KDS Web)   |
+---------+----------+   +---------+----------+   +---------+----------+   +---------+----------+
          |                        |                        |                        |
          +------------------------+------------------------+------------------------+
                                   |  HTTPS REST (JSON) + WebSockets (Socket.io)
                                   v
                      +------------+-------------+
                      |   Central Backend API    |
                      | (Node.js + Express/TS)   |
                      | - Auth & PIN Middleware  |
                      | - Order & Tax Engine     |
                      | - Audit & Invoice Engine |
                      | - Inventory Engine       |
                      +----+--------+--------+---+
                           |        |        |
         +-----------------+        |        +------------------+
         v                          v                           v
+--------+---------+      +---------+--------+        +---------+---------+
|   PostgreSQL     |      | Cloud Storage    |        | Payment Gateway   |
| (Prisma ORM)     |      | (Cloudinary/R2)  |        | (Razorpay/Stripe) |
| - ACID Txns      |      | - Dish Photos    |        | - UPI / Cards     |
| - Row Locking    |      | - Check-in Snaps |        | - Signed Webhooks |
+------------------+      +------------------+        +-------------------+
```

### 3.2 Request & Data Flow Rules
- **Menu Read Flow:** Client calls `GET /api/public/menu` → Backend returns cached active categories, items, modifier groups, and real-time `is_in_stock` flags.
- **Order Write Flow:** Client submits IDs + quantities + `attempt_id` → Backend validates in a DB transaction → saves frozen price snapshots → emits Socket.io event to Staff Tablet (or KDS if auto-approved).
- **Payment Flow:** Online payments go `Client → Gateway Checkout → Gateway Signed Webhook → Backend verifies signature → DB Transaction marks Paid + Generates Tax Invoice # → Emits Socket.io `session:closed` event`.

---

## 4. Monorepo Project & Folder Structure

### 4.1 Recommended Workspace Layout
- Keeping Web, Mobile, Backend, and Shared Code inside one repository (using **npm workspaces** or **pnpm workspaces**) prevents code drift between platforms:

```text
food-ordering-platform/
├── apps/
│   ├── api/                        # Node.js + TypeScript Backend
│   │   ├── prisma/
│   │   │   ├── schema.prisma       # Single source of truth for all DB tables
│   │   │   ├── migrations/         # Versioned SQL migrations
│   │   │   └── seed.ts             # Initial sample menu, units, categories
│   │   └── src/
│   │       ├── config/             # Env vars, DB client, Cloudinary, Gateway
│   │       ├── middleware/         # Auth, Role check, PIN check, Rate limiter
│   │       ├── modules/
│   │       │   ├── auth/           # Manager login, Staff PIN, Device lock
│   │       │   ├── restaurant/     # Onboarding, Hours, Tax slabs, Settings
│   │       │   ├── menu/           # Groups, Categories, Items, Modifiers
│   │       │   ├── tables/         # Floors, Tables, QR tokens, Move/Merge
│   │       │   ├── sessions/       # TableSession lifecycle, Join Code
│   │       │   ├── orders/         # Validation, Snapshots, KDS status, Cancel
│   │       │   ├── billing/        # Invoices, Split payments, Refunds, Drawer
│   │       │   ├── audit/          # Immutable anti-theft log writer/reader
│   │       │   ├── attendance/     # Tablet-locked clock-in/out & shifts
│   │       │   ├── inventory/      # Layer 1 & 2 stock, units, recipes, batches
│   │       │   ├── reports/        # Sales, Daily Closing, Tax, History export
│   │       │   └── webhooks/       # Payment gateway verification
│   │       ├── sockets/            # Socket.io room auth & event broadcasters
│   │       ├── jobs/               # Cron checks (idle tables, absent staff)
│   │       └── server.ts           # Entry point
│   │
│   ├── web/                        # Next.js (Customer Web + Staff + KDS + Admin)
│   │   └── src/
│   │       ├── app/
│   │       │   ├── page.tsx        # Mode selector (Dine-In QR vs Takeaway)
│   │       │   ├── t/[token]/      # Customer Dine-In QR Menu & Table Hub
│   │       │   ├── takeaway/       # Customer Takeaway Menu & Token Tracker
│   │       │   ├── staff/          # Counter Tablet POS, Approvals, Billing
│   │       │   ├── kds/            # Kitchen Display System (Full-screen)
│   │       │   └── admin/          # Owner Onboarding, Menu, Inventory, Reports
│   │       ├── components/         # Reusable UI cards, Modals, Print Layouts
│   │       └── lib/                # API client, Socket hook, Local Cart store
│   │
│   └── mobile/                     # Expo React Native (iOS & Android App)
│       └── src/
│           ├── screens/            # Entry, QR Scanner, Menu, Cart, Hub, Token
│           ├── services/           # Connects to exact same apps/api endpoints
│           └── storage/            # AsyncStorage for Cart + Device Token
│
├── packages/
│   └── shared/                     # Shared across api, web, and mobile
│       ├── types/                  # TypeScript interfaces (Menu, Order, Session)
│       ├── schemas/                # Zod validation schemas (zero mismatch!)
│       ├── constants/              # Status enums, Reason codes, Unit ratios
│       └── utils/                  # formatMoney(paise), calculateTax()
│
├── PRD.md                          # Product Requirements Document
├── TRD.md                          # Technical Requirements Document (this file)
└── package.json                    # Monorepo workspace scripts
```

### 4.2 Why `packages/shared` Is a Secret Weapon for Beginners
- **One Validation Rule:** Write `createOrderSchema` once in `packages/shared`; both the React forms (`web` & `mobile`) and the backend (`api`) validate with the exact same rules.
- **One Money Formatter:** Write `formatCurrency(14950, 'INR')` → `"₹149.50"` once so Web, Mobile, and Printed Receipts never format numbers differently.
- **Zero Typos in Status Strings:** Import `OrderStatus.COOKING` instead of typing `"cooking"` vs `"COOKING"` by hand across 20 files.

---

## 5. Complete Relational Database Schema

### 5.1 Global Database Conventions
- **Primary Keys:** Use UUIDs (`id: uuid`) or CUIDs for public/external tables (`orders`, `tables`) so nobody can guess IDs like `/orders/101`, `/orders/102`.
- **Money Columns:** Every price, tax, discount, cost, and payment column uses **`INTEGER` (or `BIGINT`)** representing minor units (e.g., paise/cents)—never `FLOAT` or `DECIMAL`.
- **Timestamps:** Store all timestamps in **UTC** (`timestamptz`), formatted in the restaurant's `timezone` (e.g., `Asia/Kolkata`) on UI and Reports.
- **Soft Deletes:** Use `is_active` / `deleted_at` on `menu_items`, `tables`, and `staff_users` so historical bills never lose foreign-key references.

---

### 5.2 Core Store, Hours, Taxes & Devices
- **`restaurants`** (Single row in v1; multi-branch ready by keeping `restaurant_id` foreign keys on child tables):
  - `id` (PK), `name`, `restaurant_type`, `country_code`, `state`, `city`, `address`, `postal_code`, `phone`, `logo_url`, `brand_color_hex`, `currency_code` (e.g., `INR`), `timezone` (e.g., `Asia/Kolkata`).
  - `fy_start_day` (`1`–`31`), `fy_start_month` (`1`–`12`).
  - `tax_inclusive_pricing` (boolean: `true` if menu prices already include tax).
  - `gst_number`, `fssai_number`, `extra_registrations_json`.
  - `is_paused` (boolean), `pause_message` (nullable text), `pause_until` (nullable timestamp).
  - `auto_approve_followup_rounds` (boolean, default `true`), `max_unpaid_tab_minor` (integer, e.g., `500000` = ₹5,000), `onboarding_completed` (boolean).
- **`operating_hours`** (Supports split lunch/dinner shifts and past-midnight hours):
  - `id` (PK), `restaurant_id` (FK), `day_of_week` (`0` Sun – `6` Sat).
  - `open_time_minutes` (`0`–`1439`, e.g., `660` = 11:00 AM).
  - `close_time_minutes` (`0`–`2879`, values `>= 1440` mean next morning! e.g., `1560` = 02:00 AM next day).
  - `is_closed` (boolean).
- **`tax_slabs`** & **`tax_components`** (Fixes Orgnyz flat-tax limitation):
  - `tax_slabs`: `id` (PK), `restaurant_id` (FK), `name` (e.g., `"Food 5%"`, `"Beverages 18%"`), `total_rate_bps` (basis points: `500` = 5.00%), `is_default` (boolean).
  - `tax_components`: `id` (PK), `tax_slab_id` (FK), `component_name` (`"CGST"`, `"SGST"`, `"VAT"`), `rate_bps` (e.g., `250` = 2.50%).
- **`registered_devices`** (Locks Staff Attendance & Counter Terminals):
  - `id` (PK), `restaurant_id` (FK), `device_name` (`"Front Counter iPad"`), `device_type` (`COUNTER_TABLET`, `KDS_SCREEN`), `device_secret_hash`, `is_active`, `last_seen_at`.

---

### 5.3 Staff, Roles & Attendance Tables
- **`staff_users`**:
  - `id` (PK), `restaurant_id` (FK), `full_name`, `email` (nullable for non-manager tablet-only staff), `password_hash` (nullable), `pin_hash` (required 4-digit hashed PIN), `role` (`OWNER`, `MANAGER`, `WAITER_CASHIER`, `KITCHEN`).
  - `assigned_station_ids` (nullable JSON array for Kitchen role), `assigned_floor_ids` (nullable JSON array; null = all tables), `is_active`, `created_at`.
- **`staff_shifts`** (Weekly scheduled roster):
  - `id` (PK), `staff_id` (FK), `day_of_week` (`0`–`6`), `shift_start_minutes`, `shift_end_minutes`, `is_day_off` (boolean).
- **`attendance_logs`**:
  - `id` (PK), `staff_id` (FK), `registered_device_id` (FK — proves in-store tablet was used!), `business_date` (date), `clock_in_at`, `clock_out_at` (nullable), `checkin_photo_url` (nullable).
  - `status` (`PRESENT`, `LATE`, `ABSENT`, `ON_LEAVE`, `MISSED_CLOCK_OUT`), `minutes_late` (integer), `edited_by_manager_id` (nullable FK), `edit_note` (nullable).

---

### 5.4 Menu, Modifiers & Stock Layer 1 Tables
- **`menu_groups`** (Also serves as Kitchen Routing Stations):
  - `id` (PK), `restaurant_id` (FK), `name` (`"Hot Kitchen"`, `"Bar & Drinks"`, `"Bakery"`), `sort_order`, `is_active`.
- **`menu_categories`**:
  - `id` (PK), `restaurant_id` (FK), `group_id` (FK → `menu_groups`), `tax_slab_id` (nullable FK → `tax_slabs`, overrides default restaurant tax), `name`, `sort_order`, `is_active`.
- **`menu_items`**:
  - `id` (PK), `restaurant_id` (FK), `category_id` (FK), `item_code` (nullable, e.g., `"B12"`), `name`, `description`, `image_url`, `base_price_minor` (integer).
  - `dietary_type` (`VEG`, `NON_VEG`, `EGG`, `VEGAN`, `JAIN`), `allergen_tags` (text array), `prep_time_minutes`, `is_bestseller` (boolean).
  - `stock_mode` (`MANUAL_TOGGLE`, `COUNTABLE`), `stock_count` (nullable integer for `COUNTABLE`), `is_in_stock` (boolean), `is_active` (boolean).
  - `available_for_delivery` (boolean, default `true` — Stage 6 hook).
- **`modifier_groups`** & **`modifier_options`** (Fixes Orgnyz Sizes/Add-Ons copy-paste bug):
  - `modifier_groups`: `id` (PK), `restaurant_id` (FK), `name` (`"Portion Size"`, `"Extra Toppings"`), `group_type` (`VARIANT_SIZE`, `ADD_ON`), `min_select` (integer, `1` = required), `max_select` (integer).
  - `modifier_options`: `id` (PK), `modifier_group_id` (FK), `name` (`"Large"`, `"Extra Cheese"`), `price_delta_minor` (integer, `>= 0`), `is_in_stock` (boolean), `sort_order`.
  - `menu_item_modifier_groups`: Join table linking `menu_item_id` ↔ `modifier_group_id` + `sort_order`.

---

### 5.5 Floors, Tables & Table Sessions (Core Anti-Prank Engine)
- **`floor_zones`**:
  - `id` (PK), `restaurant_id` (FK), `name` (`"Main Hall"`, `"Patio"`), `sort_order`.
- **`tables`**:
  - `id` (PK), `restaurant_id` (FK), `floor_zone_id` (FK), `table_name` (`"Table 5"`), `seat_capacity` (integer), `qr_token` (unique random 12-char opaque string, e.g., `"k9p2m7x4a1b8"`), `is_active` (boolean).
- **`table_sessions`** (One dining visit / Open Tab):
  - `id` (PK), `restaurant_id` (FK), `primary_table_id` (FK → `tables`), `session_label` (nullable string, e.g., `"Main Tab"`, `"Separate Bill #2"`), `status` (`PENDING_OPEN`, `OPEN`, `PAYMENT_IN_PROGRESS`, `PAID_CLOSED`, `REJECTED_CLOSED`, `WRITE_OFF_CLOSED`).
  - `join_code_hash` (hashed 4-digit Group Join Code, plus `join_code_plain` visible **only** to verified session participants & staff), `opened_by_device_token`, `opened_at`, `approved_by_staff_id` (nullable FK), `closed_at` (nullable).
  - `subtotal_minor`, `discount_minor`, `discount_type` (`NONE`, `FLAT`, `PERCENT`), `discount_reason` (nullable), `tax_total_minor`, `final_total_minor`, `paid_total_minor` (all monetary fields as integers).
- **`table_session_participants`** (Tracks all phones authorized in an `OPEN` table session via Round 1 or Join Code):
  - `id` (PK), `table_session_id` (FK), `device_token`, `guest_name` (nullable), `is_host` (boolean), `joined_at`.
  - Unique constraint on `(table_session_id, device_token)`.
- **`table_session_tables`** (Supports **Merge Tables** `Table 4 + Table 5` AND optional **Separate Bills** at the same table!):
  - `id` (PK), `table_session_id` (FK), `table_id` (FK).
  - By default, a table only holds one `OPEN` primary session (enforced via `SELECT ... FOR UPDATE` on the `tables` row during Round 1 creation); a second concurrent active session on the same `table_id` is **only** permitted when explicitly initiated as `SEPARATE_BILL` and approved by a Waiter (`Table 5 — Tab 2`).
- **`service_requests`** (`Call Waiter / Need Water / Bring Bill`):
  - `id` (PK), `table_session_id` (FK), `table_id` (FK), `request_type` (`CALL_WAITER`, `WATER_CUTLERY`, `BRING_BILL`), `status` (`PENDING`, `ATTENDED`), `requested_at`, `attended_by_staff_id` (nullable FK), `attended_at` (nullable).

---

### 5.6 Orders, Snapshots & Prank Guard Tables
- **`orders`** (One Kitchen Round / Takeaway Order — Stage 6 Delivery Ready!):
  - `id` (PK), `restaurant_id` (FK), `business_date` (date in restaurant timezone), `order_number` (human-readable daily counter, e.g., `#104`), `order_type` (`DINE_IN`, `TAKEAWAY`, and future `DELIVERY`).
  - `table_session_id` (nullable FK → required for `DINE_IN`, null for `TAKEAWAY`/`DELIVERY`).
  - `round_number` (integer for Dine-In, e.g., `1`, `2`, `3`), `pickup_token` (nullable string like `"T-104"` for `TAKEAWAY`, unique per `(restaurant_id, business_date, pickup_token)`).
  - `customer_name` (nullable), `customer_phone` (nullable), `placed_by_device_token` (nullable), `entered_by_staff_id` (nullable FK if Waiter added verbally).
  - `attempt_id` (unique UUID — **Idempotency key** preventing slow-Wi-Fi duplicates!).
  - `status` (`AWAITING_PAYMENT`, `AWAITING_COUNTER_PAYMENT`, `WAITING_CONFIRMATION`, `SENT_TO_KITCHEN`, `COOKING`, `READY`, `SERVED_OR_PICKED_UP`, `CANCELLED`, `REJECTED`).
  - `subtotal_minor`, `tax_total_minor`, `grand_total_minor` (integer minor units).
  - `undo_deadline_at` (nullable timestamp — 30s grace window after submit), `expires_at` (nullable timestamp — e.g. 30m auto-expire for unpaid `AWAITING_COUNTER_PAYMENT` takeaway orders).
  - `cancel_request_status` (`NONE`, `PENDING`, `APPROVED`, `DECLINED`), `cancel_request_reason` (nullable), `cancel_requested_at` (nullable), `cancel_resolved_by_staff_id` (nullable FK).
  - `approved_by_staff_id` (nullable FK), `cancel_reason` (nullable), `cancelled_by_actor` (nullable), `created_at`, `sent_to_kitchen_at`, `ready_at`, `completed_at`.
  - *Future Stage 6 Nullable Hooks:* `customer_id`, `delivery_address_id`, `delivery_fee_minor`, `packaging_fee_minor`, `rider_id`.
- **`order_items`** (Frozen Price & Name Snapshots!):
  - `id` (PK), `order_id` (FK), `menu_item_id` (FK), `menu_group_id` (FK — remembers KDS station!), `item_name_snapshot`, `unit_price_snapshot_minor`, `tax_rate_bps_snapshot`, `tax_slab_name_snapshot`, `quantity` (integer), `cooking_note` (nullable).
  - `kitchen_status` (`QUEUED`, `COOKING`, `READY`, `SERVED`, `VOIDED`), `void_reason` (nullable), `voided_by_staff_id` (nullable FK), `line_total_minor` (integer).
- **`order_item_modifiers`** (Frozen Add-On Snapshots!):
  - `id` (PK), `order_item_id` (FK), `modifier_option_id` (nullable FK), `group_name_snapshot`, `option_name_snapshot`, `price_delta_snapshot_minor`.
- **`blocked_devices`** (Prank Prevention):
  - `id` (PK), `restaurant_id` (FK), `device_token`, `reason`, `blocked_by_staff_id` (FK), `blocked_until` (timestamp).

---

### 5.7 Billing, Invoices, Split Payments, Refunds, Cash Drawer & Audit Logs
- **`invoice_sequences`** (Row-locked counter guaranteeing gap-free sequential tax invoices & credit notes):
  - `restaurant_id` (PK/FK), `fiscal_year` (e.g., `"2026-27"`), `doc_type` (`INVOICE`, `CREDIT_NOTE`), `last_number` (integer). Composite PK `(restaurant_id, fiscal_year, doc_type)`.
- **`invoices`** (Created **ONLY** at final billing/payment — never at KOT!):
  - `id` (PK), `restaurant_id` (FK), `invoice_number` (unique string, e.g., `"INV-2026-0042"`), `table_session_id` (nullable FK), `takeaway_order_id` (nullable FK).
  - `subtotal_minor`, `discount_minor`, `tax_breakdown_json` (e.g., `[{"name":"CGST 2.5%","amount":3500},{"name":"SGST 2.5%","amount":3500}]`), `grand_total_minor`.
  - `customer_contact_for_receipt` (nullable phone/email), `issued_at`, `issued_by_staff_id` (nullable FK).
- **`payments`** (Supports **Split Payments** `Cash + UPI + Card` cleanly!):
  - `id` (PK), `restaurant_id` (FK), `invoice_id` (nullable FK), `table_session_id` (nullable FK), `takeaway_order_id` (nullable FK).
  - `method` (`CASH`, `UPI_ONLINE`, `CARD_ONLINE`, `CARD_POS_MACHINE`, `UPI_COUNTER_QR`).
  - `amount_minor` (integer `> 0`), `status` (`PENDING`, `CAPTURED`, `FAILED`), `gateway_order_id` (nullable), `gateway_payment_id` (nullable, unique to block duplicate webhooks), `recorded_by_staff_id` (nullable FK), `paid_at`.
- **`credit_notes`** (Refunds tied directly to original Invoices!):
  - `id` (PK), `restaurant_id` (FK), `credit_note_number` (e.g., `"CN-2026-0001"`), `original_invoice_id` (FK → `invoices`), `refund_amount_minor`, `tax_reversed_minor`, `refund_method` (`CASH`, `GATEWAY_REVERSAL`), `reason`, `approved_by_manager_id` (FK), `created_at`.
- **`cash_drawer_shifts`** & **`cash_drawer_movements`** (Real Daily Closing!):
  - `cash_drawer_shifts`: `id` (PK), `restaurant_id` (FK), `opened_by_staff_id`, `opened_at`, `opening_float_minor`, `closed_by_staff_id` (nullable), `closed_at` (nullable), `expected_cash_minor`, `actual_counted_cash_minor`, `variance_minor`, `status` (`OPEN`, `CLOSED`).
  - `cash_drawer_movements`: `id` (PK), `shift_id` (FK), `movement_type` (`PAY_IN`, `PETTY_CASH_PAY_OUT`), `amount_minor`, `reason`, `recorded_by_staff_id`, `created_at`.
- **`audit_logs`** (Append-Only Anti-Theft Ledger):
  - `id` (PK), `restaurant_id` (FK), `actor_type` (`STAFF`, `GUEST`, `SYSTEM`), `actor_staff_id` (nullable FK), `approver_manager_id` (nullable FK), `entity_type` (`ORDER`, `ORDER_ITEM`, `TABLE_SESSION`, `INVOICE`, `STAFF`, `MENU_ITEM`), `entity_id`, `action_type` (`ORDER_CANCEL`, `POST_KOT_VOID`, `DISCOUNT_APPLIED`, `REFUND_ISSUED`, `TABLE_WRITE_OFF`, `PIN_OVERRIDE`), `reason_code`, `reason_note`, `monetary_impact_minor`, `metadata_json`, `created_at`.
- **`meal_ratings`**:
  - `id` (PK), `restaurant_id` (FK), `invoice_id` (unique FK — 1 rating per bill), `stars` (`1`–`5`), `comment` (nullable), `created_at`.

---

### 5.8 Inventory Layer 2 Tables (Raw Materials, Units, Batches & Recipes)
- **`units`** (Built-in Base-Unit Conversion):
  - `id` (PK), `name` (`"Kilogram"`, `"Gram"`, `"Liter"`, `"Milliliter"`, `"Piece"`), `symbol` (`"kg"`, `"g"`, `"L"`, `"ml"`, `"pc"`), `dimension` (`WEIGHT`, `VOLUME`, `COUNT`), `to_base_multiplier` (e.g., `kg` = `1000`, `g` = `1`, `dozen` = `12`).
- **`raw_materials`**:
  - `id` (PK), `restaurant_id` (FK), `name` (`"Mozzarella Cheese"`), `category_name`, `base_unit_id` (FK → `g`), `display_unit_id` (FK → `kg`), `current_base_qty` (numeric/bigint in base unit), `min_threshold_base_qty`, `avg_cost_per_base_unit_minor`, `auto_disable_menu_on_zero` (boolean).
- **`suppliers`**:
  - `id` (PK), `restaurant_id` (FK), `name`, `contact_person`, `phone`, `email`, `gst_number`, `address_json`, `is_active`.
- **`purchases`** & **`purchase_items`** (Unified Purchase + Payment + Batch creation):
  - `purchases`: `id` (PK), `restaurant_id` (FK), `supplier_id` (FK), `supplier_invoice_no`, `purchase_date`, `tax_minor`, `discount_minor`, `grand_total_minor`, `paid_amount_minor`, `payment_status` (`PAID`, `PARTIAL`, `UNPAID`), `status` (`DRAFT`, `POSTED`), `created_by_staff_id`.
  - `purchase_items`: `id` (PK), `purchase_id` (FK), `raw_material_id` (FK), `entered_qty`, `entered_unit_id` (FK), `base_qty_converted`, `unit_cost_minor`, `batch_number` (nullable), `expiry_date` (nullable).
- **`inventory_batches`** (FIFO Expiry Tracking):
  - `id` (PK), `raw_material_id` (FK), `purchase_item_id` (nullable FK), `batch_number`, `received_base_qty`, `remaining_base_qty`, `unit_cost_minor`, `received_at`, `expiry_date`.
- **`recipes`** & **`recipe_ingredients`** (Supports Dish Sizes, Add-Ons & Sub-Recipes!):
  - `recipes`: `id` (PK), `restaurant_id` (FK), `target_type` (`MENU_ITEM`, `MODIFIER_OPTION`, `SUB_RECIPE`), `target_id` (FK), `yield_base_qty` (used for sub-recipes like `5000 ml Pizza Sauce`), `is_active`.
  - `recipe_ingredients`: `id` (PK), `recipe_id` (FK), `ingredient_type` (`RAW_MATERIAL`, `SUB_RECIPE`), `ingredient_id`, `qty_in_unit`, `unit_id` (FK).
- **`stock_movements`** (Append-Only Inventory Ledger):
  - `id` (PK), `restaurant_id` (FK), `raw_material_id` (FK), `batch_id` (nullable FK), `movement_type` (`OPENING_STOCK`, `PURCHASE`, `ORDER_DEDUCT`, `CANCEL_RESTORE`, `WASTAGE`, `EXPIRED_DISCARD`, `STAFF_MEAL`, `THEFT`, `PHYSICAL_AUDIT`), `delta_base_qty` (signed integer), `unit_cost_minor`, `reference_id` (order/purchase ID), `note`, `created_by_staff_id`, `created_at`.

---

## 6. State Machines & Concurrency Control

### 6.1 `TableSession` State Machine (`DINE_IN`)
- Allowed transitions ONLY:
  - `PENDING_OPEN` → `OPEN` (Waiter approves Round 1) OR `REJECTED_CLOSED` (Waiter rejects prank).
  - `OPEN` → `PAYMENT_IN_PROGRESS` (Guest or Staff initiates payment).
  - `PAYMENT_IN_PROGRESS` → `OPEN` (Customer cancels online payment window before paying).
  - `PAYMENT_IN_PROGRESS` → `PAID_CLOSED` (Full `paid_total_minor >= final_total_minor` recorded).
  - `OPEN` → `WRITE_OFF_CLOSED` (Manager-only PIN + Audit reason if guests walked out unpaid).
- **Locking Rule:** Reject any `POST /api/orders` for a `TableSession` in `PAYMENT_IN_PROGRESS` or `*_CLOSED` with HTTP `409 Conflict`.

### 6.2 `Order` Ticket State Machine
- **Dine-In Flow:**
  - Round 1 (empty table): `WAITING_CONFIRMATION` → `SENT_TO_KITCHEN` (or `REJECTED` / `CANCELLED`).
  - Follow-up Rounds (when auto-approve ON): starts directly at `SENT_TO_KITCHEN`.
- **Kitchen & Cancel Request Flow:**
  - `SENT_TO_KITCHEN` → `COOKING` → `READY` → `SERVED_OR_PICKED_UP`.
  - **Mid-Cooking Cancel Request:** Never overwrite `orders.status` with `REQUEST_CANCEL` (otherwise the kitchen loses whether items are `COOKING` or `READY`). Instead set `cancel_request_status = 'PENDING'`; only a Manager PIN approval transitions `orders.status` from `COOKING` → `CANCELLED` (+ writes Audit Log + Wastage stock movement).
- **Takeaway Flow:**
  - Online Pay: `AWAITING_PAYMENT` → (Webhook success) → `SENT_TO_KITCHEN` → `COOKING` → `READY` → `SERVED_OR_PICKED_UP`.
  - Counter Pay: `AWAITING_COUNTER_PAYMENT` → (Cashier marks paid) → `SENT_TO_KITCHEN` → `COOKING` → `READY` → `SERVED_OR_PICKED_UP` (auto-transitions to `CANCELLED` if `expires_at` passes unpaid).

### 6.3 Preventing Race Conditions (Database Transactions + Row Locks)
- **Sequential Invoice Numbering (Zero Gaps, Zero Duplicates):**
  - Wrap final billing in `prisma.$transaction(async (tx) => { ... })`.
  - Lock the sequence row with SQL `SELECT * FROM invoice_sequences WHERE restaurant_id = $1 FOR UPDATE`.
  - Increment `last_number` by `1` **only** if all payment/validation checks succeed; if anything fails, transaction rolls back and `last_number` never advances!
- **Countable Inventory Deduction:**
  - Inside the order confirmation transaction, run atomic conditional update:
    `UPDATE menu_items SET stock_count = stock_count - $qty WHERE id = $id AND stock_count >= $qty`.
  - If `0` rows updated → another customer just bought the last soda can 1 millisecond ago → roll back cleanly and return `409 Out of Stock`.
- **Two Friends Clicking "Pay Bill" Simultaneously:**
  - Lock the `table_sessions` row (`FOR UPDATE`); the first request switches status to `PAYMENT_IN_PROGRESS`, and the second request immediately receives the active payment state instead of creating two online payment links.

---

## 7. REST API Specification (Core Endpoints)

### 7.1 API Conventions
- **Base URL:** `/api/v1`
- **Health Check:** `GET /api/v1/health` — `[Public]` Returns `{ ok: true, db: "up", timestamp }`.
- **Content-Type:** `application/json` (except image uploads which use `multipart/form-data` or direct pre-signed URL upload).
- **Idempotency Header / Field:** Order creation requires `attempt_id` (UUID v4) in request body.
- **Cross-Origin Auth Rule:** Because `apps/web` (Vercel) and `apps/api` (Railway/Render) can live on separate domains, send tokens via `Authorization: Bearer <token>` and terminal secrets via `X-Device-Token: <device_secret>` (or proxy `/api/*` via Next.js rewrites on the same domain if using `HttpOnly` cookies—never rely on third-party cross-origin cookies on iOS/iPadOS Safari).
- **Role Tags:** `[Public]`, `[Guest/Device]`, `[Staff: Waiter+]`, `[Staff: Kitchen+]`, `[Manager/Owner]`, `[Registered Tablet Only]`, `[Gateway Webhook]`.

### 7.2 Auth, Devices & Staff PIN Switching
- `POST /api/v1/auth/owner/register` — `[Public]` Create initial Owner account + blank restaurant onboarding state (plus initial `invoice_sequences` rows).
- `POST /api/v1/auth/owner/login` — `[Public]` Email + Password login → returns `access_token` (Bearer JWT, or same-origin `HttpOnly` cookie via proxy) + `restaurant_id` + `onboarding_completed`.
- `POST /api/v1/auth/device/register` — `[Manager/Owner]` Register a physical restaurant tablet (`Counter Tablet` or `KDS Screen`) → issues long-lived signed `device_secret` stored on that terminal and sent via `X-Device-Token`.
- `POST /api/v1/auth/staff/pin-switch` — `[Registered Tablet]` Staff picks their `staff_id` + enters 4-digit `pin` → returns short-lived `staff_session_token` (4h expiry) encoding `{ staff_id, role, assigned_stations, assigned_floors }`.
- `POST /api/v1/auth/manager/verify-pin` — `[Staff: Waiter+]` Verifies Manager 4-digit override PIN for sensitive actions (voids, discounts, refunds) and returns a 1-time `override_token` valid for 2 minutes.

### 7.3 Restaurant Setup, Menu, Staff & Tables (Stage 1)
- `GET /api/v1/admin/restaurant` / `PATCH /api/v1/admin/restaurant` — `[Manager/Owner]` Read/update profile, brand color, FY dates, tax inclusive toggle, pause switch (`is_paused`, `pause_message`).
- `PUT /api/v1/admin/hours` — `[Manager/Owner]` Replace 7-day operating hour slots (validates past-midnight slots cleanly).
- `GET/POST/PATCH/DELETE /api/v1/admin/tax-slabs` — `[Manager/Owner]` Manage tax slabs and components (`CGST + SGST`).
- `GET/POST/PATCH /api/v1/admin/staff` & `PUT /api/v1/admin/staff/:id/shifts` — `[Manager/Owner]` Create/edit/deactivate staff accounts, assign 4-digit PINs/stations/floors, and set weekly attendance shifts.
- `POST /api/v1/admin/media/sign` — `[Manager/Owner]` Returns short-lived Cloudinary/R2 signed upload parameters.
- `POST/PATCH/DELETE /api/v1/admin/menu/groups` | `.../categories` | `.../items` | `.../modifier-groups` — `[Manager/Owner]` Full CRUD for menu hierarchy.
- `PATCH /api/v1/kds/items/:id/stock` — `[Staff: Kitchen+]` Fast 1-tap `is_in_stock` toggle directly from KDS or Staff Tablet.
- `GET/POST/PATCH /api/v1/admin/tables` — `[Manager/Owner]` Manage floors/tables + `POST /api/v1/admin/tables/:id/regenerate-qr` to rotate compromised QR tokens.

### 7.4 Customer Entry, Menu & Ordering (Stages 2 & 3)
- `GET /api/v1/public/bootstrap` — `[Public]` Accepts optional `?restaurant_slug=` (defaults to single restaurant in v1); returns restaurant name, logo, brand color, `is_open_now` (computed from hours + `is_paused`), and pause banner.
- `GET /api/v1/public/table/:qr_token` — `[Public]` Resolves opaque table QR token → returns `{ table_name, floor_name, active_sessions: [{ id, session_label, status, requires_join_code }] }` (never leaks guest phone numbers or unverified bills!).
- `POST /api/v1/public/sessions/join` — `[Guest/Device]` Verifies 4-digit `join_code` on an already-`OPEN` table → inserts row in `table_session_participants` and returns a signed `guest_session_token` (JWT) authorizing `GET /sessions/:id` and Socket.io `session:{id}`.
- `GET /api/v1/public/menu` — `[Public]` Accepts optional `?restaurant_slug=`; returns active groups, categories, items, modifier groups, dietary/allergen tags, and live `is_in_stock` status.
- `POST /api/v1/orders` — `[Guest/Device or Staff: Waiter+]`
  - Body: `{ order_type, restaurant_slug?, table_token?, table_session_id?, join_code?, start_separate_bill?, device_token, attempt_id, customer_name?, customer_phone?, payment_choice?, items: [...] }`.
  - Validates store open, device not blocked, stock counts, modifier `min/max`, computes prices & tax on server, snapshots items, creates Order (`WAITING_CONFIRMATION`, `SENT_TO_KITCHEN`, or `AWAITING_*PAYMENT`).
  - For Round 1 `DINE_IN`, registers host in `table_session_participants` and returns `guest_session_token`. For Waiter verbal orders (`[Staff: Waiter+]`), accepts `table_session_id` directly and fires straight to `SENT_TO_KITCHEN`.
- `GET /api/v1/sessions/:session_id` — `[Guest/Device with valid guest_session_token or Staff: Waiter+]` Returns live Table Hub (Round 1..N items, kitchen statuses, Join Code, running totals).
- `POST /api/v1/orders/:id/cancel` — `[Guest/Device]` Self-cancels immediately if `WAITING_CONFIRMATION` (or within 30s grace window); sets `cancel_request_status = 'PENDING'` + alerts Staff if already `COOKING`.
- `POST /api/v1/sessions/:id/service-request` — `[Guest/Device]` Sends `CALL_WAITER` / `WATER_CUTLERY` / `BRING_BILL` (enforces 60s Redis/DB cooldown per table).

### 7.5 Staff POS, KDS & Billing (Stages 3 & 4)
- `GET /api/v1/staff/floor-overview` — `[Staff: Waiter+]` Live table grid with active session(s), running total, idle minutes, and pending alerts.
- `POST /api/v1/staff/orders/:id/approve` / `POST .../reject` — `[Staff: Waiter+]` Approves Round 1 (opens `TableSession`, generates Join Code, fires KDS) or rejects prank (`+ optional block_device: true`).
- `POST /api/v1/staff/takeaway/:id/confirm-counter-payment` — `[Staff: Waiter+]` Marks `AWAITING_COUNTER_PAYMENT` takeaway order paid, issues Tax Invoice, and fires ticket to KDS.
- `PATCH /api/v1/staff/service-requests/:id/attend` — `[Staff: Waiter+]` Marks `CALL_WAITER` / `WATER_CUTLERY` / `BRING_BILL` resolved.
- `POST /api/v1/staff/orders/:id/items/:item_id/void` — `[Staff: Waiter+ with Manager override_token if COOKING/SERVED]` Voids single item, writes immutable `audit_logs` row, adjusts bill.
- `POST /api/v1/staff/sessions/:id/discount` — `[Staff: Waiter+ with Manager override_token]` Applies flat or % discount + mandatory reason + `audit_logs`.
- `POST /api/v1/staff/sessions/:id/write-off` — `[Manager/Owner with override_token]` Closes unpaid walk-out table (`WRITE_OFF_CLOSED`) + mandatory `audit_logs`.
- `POST /api/v1/staff/sessions/:id/move` — `[Staff: Waiter+]` Moves open session to target empty `table_id`.
- `POST /api/v1/staff/sessions/merge` — `[Staff: Waiter+]` Links multiple `table_id`s into one `table_session_id`.
- `GET /api/v1/kds/tickets` — `[Staff: Kitchen+]` Lists active tickets filtered by `station_id` + last 20 completed tickets for Recall.
- `PATCH /api/v1/kds/orders/:id/status` & `PATCH /api/v1/kds/order-items/:id/status` — `[Staff: Kitchen+]` Advances `SENT_TO_KITCHEN → COOKING → READY → SERVED` (and supports `RECALL` from completed drawer).
- `POST /api/v1/billing/sessions/:id/start-payment` — `[Guest/Device or Staff: Waiter+]` Locks session to `PAYMENT_IN_PROGRESS` and creates online gateway order if paying online.
- `POST /api/v1/billing/sessions/:id/cancel-payment` — `[Guest/Device or Staff: Waiter+]` Unlocks `PAYMENT_IN_PROGRESS` back to `OPEN` if no payment is `CAPTURED`.
- `POST /api/v1/billing/sessions/:id/record-payment` — `[Staff: Waiter+]` Records Cash / Counter Card / Counter UPI payment (supports multiple partial payments); when `paid >= total`, generates gap-free `Invoice`, closes session, resets table!
- `POST /api/v1/billing/invoices/:id/refund` — `[Manager/Owner with override_token]` Issues full/partial refund + creates linked `CreditNote` + writes `audit_logs`.
- `POST /api/v1/public/invoices/:id/feedback` — `[Public]` Saves optional receipt contact + 1–5 star meal rating.
- `POST /api/v1/webhooks/payments` — `[Gateway Webhook]` Verifies HMAC signature, marks `Payment` captured, issues `Invoice` idempotently.

### 7.6 Attendance, Cash Drawer, Inventory & Reports (Stage 5)
- `POST /api/v1/attendance/clock-in` & `POST .../clock-out` — `[Registered Counter Tablet Only]` Validates device token + Staff PIN + optional photo URL; computes `PRESENT` / `LATE`.
- `GET /api/v1/admin/attendance?date=YYYY-MM-DD` — `[Manager/Owner]` Remote attendance dashboard & absent alerts.
- `POST /api/v1/cash-drawer/open` | `.../movement` | `.../close` — `[Staff: Waiter+]` Shift cash reconciliation (`Opening Float + Cash Sales - Payouts vs Actual Count`).
- `GET/POST /api/v1/inventory/raw-materials` | `.../purchases` | `.../recipes` | `.../batches` | `.../adjustments` — `[Manager/Owner]` Layer 2 inventory CRUD with automatic unit conversions and stock ledger writes.
- `GET /api/v1/reports/daily-closing` | `.../sales` | `.../menu` | `.../audit-voids` | `.../tax-invoices` | `.../history` — `[Manager/Owner]` JSON + `?format=xlsx|csv|pdf` exports.

---

## 8. Real-Time Updates (WebSockets + Polling Fallback)

### 8.1 Socket.io Room Topology
- **Authentication on Connect:** Client passes JWT / `device_token` in Socket handshake; server verifies signature and places socket **only** into authorized rooms:
  - `restaurant:{id}:staff` — Receives new table approvals, waiter calls, cancel requests, payment alerts.
  - `restaurant:{id}:kds` (or `restaurant:{id}:kds:{station_id}`) — Receives approved food tickets and item bumps.
  - `session:{session_id}` — Joined by seated guests at Table 5 (receives Round status updates, Join Code unlock, `PAYMENT_IN_PROGRESS`, `PAID_CLOSED`).
  - `order:{takeaway_order_id}` — Joined by Takeaway customer (receives `Cooking → Ready #T-104`).

### 8.2 Key Real-Time Events
- `order:approval_needed` → Staff Tablet plays looping chime until Waiter clicks Approve/Reject.
- `kds:ticket_created` → Kitchen screen pops in new card + chimes once.
- `kds:item_updated` → Updates both Customer Active Hub and Staff Floor View live.
- `table:service_alert` → Flashes `"Table 5: Need Water"` banner on Staff Tablet.
- `menu:stock_changed` → Immediately grays out `Sold Out` dish on open customer screens without page refresh!

### 8.3 Resilient Wi-Fi Fallback
- Every Web/Mobile client tracks `socket.connected`.
- If Socket disconnects for `> 3 seconds`, client automatically starts a **lightweight 5-second `GET` poll** (`?since=last_timestamp`) and stops polling as soon as WebSocket reconnects.
- Show a subtle top badge on KDS/Staff Tablet (`"Offline — Reconnecting..."`) if API calls fail for `> 10 seconds` so staff never unknowingly miss orders during an internet outage.

---

## 9. Authentication, RBAC & Anti-Prank Security

### 9.1 Security Controls Checklist
- **Password & PIN Hashing:** Hash Manager passwords with `argon2id` (or `bcrypt` cost 12) and Staff 4-digit PINs with `bcrypt` + per-restaurant salt.
- **PIN Brute-Force Lockout:** Allow max **5 wrong PIN attempts** per tablet within 5 minutes, then temporarily lock PIN entry for 5 minutes and log a security alert.
- **Tablet Lock Enforcement for Attendance:**
  - `Registered Counter Tablet` receives a signed `device_secret` token during one-time Manager setup (stored in browser storage and sent via `X-Device-Token` header, or same-origin `HttpOnly` cookie if API is proxied under the Web domain).
  - `POST /attendance/clock-in` **requires** a valid `COUNTER_TABLET` device token (verified against `registered_devices.device_secret_hash`)—calling it from a personal phone at home returns `403 Forbidden`.
- **Guest Session Security (`DINE_IN`):**
  - Generate `device_token` (random 32-byte UUID) on first visit, and issue a server-signed `guest_session_token` (JWT) upon Round 1 creation or `sessions/join` so unauthorized devices cannot spoof another table's `device_token`.
  - Never expose `join_code_plain` to any device that hasn't either (a) opened the session, or (b) entered the Join Code correctly.
  - Enforce rate limits via **Redis** (or PostgreSQL/in-memory rate limiter in single-server v1):
    - Max `2` unapproved `WAITING_CONFIRMATION` orders per `device_token`.
    - Max `1` service request (`Call Waiter`) per `60 seconds` per table.
    - Max `5` failed Join Code guesses per table per 10 minutes.
- **Standard API Hardening:**
  - Strict CORS allow-list (`web` domain only; mobile apps don't rely on browser CORS).
  - Parameterized SQL via Prisma (blocks SQL injection).
  - Automatic HTML escaping in React/Next.js (blocks XSS on cooking notes/dish names).
  - Webhook HMAC-SHA256 verification using raw request body buffer.

---

## 10. Money Math, Tax Engine, Invoices & Printing

### 10.1 Integer Minor-Unit Math (Zero Floating-Point Bugs)
- Store `₹199.00` as `19900` (paise).
- Example Discount Math (`10%` off `₹199.00`):
  - `Math.round((19900 * 1000) / 10000)` = `1990` paise (`₹19.90`).
  - Always use consistent **Half-Up rounding** (`Math.round`) per invoice line/slab in one shared function inside `packages/shared`.

### 10.2 Tax Calculation Formulas (Inclusive vs. Exclusive)
- **Case A — Tax-Exclusive (Tax added on top of menu price):**
  - Item Subtotal after discount = `10000` (`₹100.00`), Tax Slab = `5%` (`500 bps`: CGST `2.5%` + SGST `2.5%`).
  - `CGST = Math.round(10000 * 250 / 10000) = 250` (`₹2.50`).
  - `SGST = Math.round(10000 * 250 / 10000) = 250` (`₹2.50`).
  - `Grand Total = 10000 + 250 + 250 = 10500` (`₹105.00`).
- **Case B — Tax-Inclusive (Menu price `₹105.00` already includes 5% tax):**
  - `Taxable Base = Math.round(10500 * 10000 / (10000 + 500)) = 10000` (`₹100.00`).
  - `Total Tax = 10500 - 10000 = 500` (`₹5.00`), split proportionally across components (`CGST ₹2.50`, `SGST ₹2.50`).
  - `Grand Total = 10500` (`₹105.00`).
- **Odd-Paise Component Split Rule:** When splitting `Total Tax` across multiple components (e.g., `CGST 2.5%` + `SGST 2.5%`), calculate `Math.round(...)` for components `0 .. N-2`, and set the final component to `Total Tax - sum(previous_components)` so `CGST + SGST` always sums to `Total Tax` to the exact paisa (e.g., `6905` → `3452 + 3453`).
- **Per-Category Support:** Group cart/session items by their `tax_slab_id`, calculate tax per slab, and sum into `tax_breakdown_json` on the `Invoice`.

### 10.3 Printing Architecture (Receipts, Table QR Cards & Optional KOT)
- **v1 Simple & Zero-Install Printing (Recommended for MVP):**
  - Generate dedicated clean HTML print views formatted with CSS `@page { size: 80mm auto; margin: 0; }` for standard 80mm USB/Bluetooth thermal receipt printers connected to the Counter Windows/Mac/Android browser (`window.print()`).
  - Generate Table QR stickers as crisp vector SVG → downloadable PNG/PDF directly in the browser (`qrcode` npm package).
- **v2 Optional Silent Print Bridge:**
  - If restaurant later wants 1-click silent background KOT printing without browser print popups, add a lightweight local Node/Electron print-agent paired via WebSocket (`printer_pairing_code`) similar to Orgnyz—scoped by Kitchen Station.

---

## 11. Media Storage, Caching & Performance

### 11.1 Image Upload Pipeline
- **No Binary Files in PostgreSQL:** Store only HTTPS URLs (`image_url`).
- **Upload Flow:**
  1. Owner selects photo in Admin Web → Frontend validates file type (`JPG/PNG/WebP`) and size (`<= 2 MB`) immediately before upload.
  2. Frontend requests a short-lived signed upload token from `POST /api/v1/admin/media/sign` → uploads directly to **Cloudinary / Cloudflare R2**.
  3. Cloudinary automatically serves resized, compressed WebP images (e.g., `400×400` thumbnails for mobile menu cards, `< 80 KB` each) so QR menus load fast even on weak mobile data.

### 11.2 Menu Caching & Instant Invalidation
- Store compiled JSON menu in server memory (or Redis) keyed by `restaurant_id` (`TTL: 5 minutes`).
- **Instant Cache Bust:** Whenever Owner edits a dish/price or Kitchen toggles `Sold Out`, clear that cache key immediately and emit Socket.io `menu:stock_changed` so customers never see stale prices or availability.

---

## 12. Error Handling, Logging & UI Validation Rules

### 12.1 Standard Backend Error Contract
- Every API error returns a clean, predictable JSON shape—never raw HTML or stack traces:
```json
{
  "error": {
    "code": "ITEM_OUT_OF_STOCK",
    "message": "Paneer Tikka just sold out. Please remove it from your cart.",
    "details": [{ "menu_item_id": "item_123", "name": "Paneer Tikka" }]
  }
}
```
- **Common Machine-Readable Error Codes:**
  - `RESTAURANT_CLOSED`, `RESTAURANT_PAUSED`, `TABLE_PAYMENT_LOCKED`, `INVALID_JOIN_CODE`, `DEVICE_BLOCKED`, `ITEM_OUT_OF_STOCK`, `DUPLICATE_ATTEMPT`, `MANAGER_PIN_REQUIRED`, `PIN_LOCKED_OUT`, `INVALID_STATE_TRANSITION`.

### 12.2 Frontend UX & Validation Rules (Fixing Orgnyz Bugs)
- **Validate on Blur or Submit Only:** Never render red error borders or `"Name is required"` text when a form opens empty.
- **No Unmounted Background Polling:** During Onboarding (`onboarding_completed === false`), suppress dashboard/order/limit polling so the browser console stays 100% clean.
- **No Internal Dev Telemetry:** Never show AI token counts, USD API costs, or debug error codes in Owner Billing or Dashboards.
- **Scroll-Safe Modals & Sidebars:** Every sidebar (`1280×720` laptop) and filter popover uses `max-h-[...] overflow-y-auto` so bottom links and `Apply / Reset` buttons never get clipped off-screen.

---

## 13. Automated Testing & QA Strategy

### 13.1 Unit Tests (`Vitest` — Fast, Runs in Seconds)
- Test `calculateTax()` for both Tax-Inclusive and Tax-Exclusive edge cases (odd numbers like `₹99`, `₹149`, multi-slab carts).
- Test Unit Conversions (`1.5 kg` → `1500 g`, `2 dozen` → `24 pc`).
- Test State Machine guards (ensure `PAID_CLOSED` cannot transition back to `OPEN`, `SERVED` cannot self-cancel).

### 13.2 Integration / API Tests (`Vitest + Supertest + Test PostgreSQL`)
- **Security & Price Tamper Test:** Send fake item prices in `POST /orders` → verify database saves real catalog price.
- **Idempotency Test:** Fire 5 parallel `POST /orders` calls with the same `attempt_id` → assert only `1` row created.
- **Concurrency & Invoice Gap Test:** Simulate 10 parallel `record-payment` completions → assert sequential `INV-001` through `INV-010` with zero gaps and zero duplicates; simulate 1 failed payment mid-transaction → assert sequence does not skip a number.
- **RBAC & Device Lock Test:** Call `POST /admin/menu/items` as Waiter (`403`); call `POST /attendance/clock-in` without registered tablet secret (`403`).

### 13.3 End-to-End (E2E) Tests (`Playwright`)
- **Full Restaurant Happy Path:** Scan QR (`Table 5`) → Add 2 items → Staff Tablet sees chime & approves → KDS marks `Cooking → Ready` → Friend #2 joins via 4-digit code & adds Round 2 → Split Payment (`Cash + UPI`) → Invoice generated & Table 5 resets to `EMPTY`.

---

## 14. Environments, Deployment & 10-Step Build Order

### 14.1 Environments & Hosting (Beginner-Friendly & Low Cost)
- **Local Development:**
  - PostgreSQL running via local Docker (`docker compose up -d`) or free cloud dev DB (Neon / Supabase).
  - `apps/api` on `http://localhost:4000`, `apps/web` on `http://localhost:3000`, `apps/mobile` via **Expo Go** app on your real phone over Wi-Fi!
- **Production Deployment:**
  - **Database:** Managed PostgreSQL (**Neon** or **Supabase** — automated daily backups!).
  - **Backend (`apps/api`):** **Railway** or **Render** (keeps WebSockets alive 24/7 with zero server maintenance).
  - **Frontend (`apps/web`):** **Vercel** (instant deploys on `git push` + global CDN for fast QR scans).
  - **Mobile (`apps/mobile`):** **EAS Build (Expo Application Services)** to produce Android `.apk`/`.aab` and iOS `.ipa` builds without needing complex native Xcode/Android Studio setup on Day 1.

### 14.2 Required Environment Variables Checklist
- **Backend (`apps/api/.env`):**
  - `DATABASE_URL` (PostgreSQL connection string)
  - `JWT_SECRET` & `DEVICE_TOKEN_SECRET` (long random 64-char strings)
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
  - `PAYMENT_GATEWAY_KEY_ID`, `PAYMENT_GATEWAY_KEY_SECRET`, `PAYMENT_WEBHOOK_SECRET`
  - `CORS_ORIGIN` (`https://yourrestaurant.com`)
- **Web (`apps/web/.env.local`):**
  - `NEXT_PUBLIC_API_URL` (`https://api.yourrestaurant.com`)
  - `NEXT_PUBLIC_SOCKET_URL` (`https://api.yourrestaurant.com`)
- **Mobile (`apps/mobile/.env`):**
  - `EXPO_PUBLIC_API_URL` (`https://api.yourrestaurant.com`)

### 14.3 Exact 10-Step Technical Build Order (Intern Roadmap)
Follow this sequence strictly—never build UI screens before the backend endpoints they depend on are tested and working:
1. **Step 1 — Monorepo & Shared Package:** Initialize `apps/api`, `apps/web`, `apps/mobile`, and `packages/shared` (money formatter, status enums, Zod schemas).
2. **Step 2 — Database Schema & Seed Script:** Write Prisma schema for Stage 1–4 core tables, run first migration, and seed 1 sample restaurant, 5 tables, and 10 dishes.
3. **Step 3 — Auth, Device Lock & Onboarding APIs:** Build Owner login, Staff PIN switching, and Onboarding/Settings endpoints; test with Postman/Thunder Client.
4. **Step 4 — Menu & Table QR APIs + Owner Web UI:** Build `/admin/menu`, `/admin/tables` (QR download), `/admin/hours`, and `/admin/settings` first so you can manage test data visually.
5. **Step 5 — Ordering, Idempotency & State Machine APIs:** Build `POST /orders`, `TableSession` auto-open, Join Code, and `approve/reject` endpoints; write Vitest unit + API tests for price tampering & duplicate `attempt_id`.
6. **Step 6 — Staff Tablet & KDS Web Views (`/staff`, `/kds`):** Wire Socket.io chimes, approval queue, KDS cards/timers, and item-level `Cooking → Ready → Served` buttons.
7. **Step 7 — Customer Mobile Web (`/t/[token]`, `/takeaway`):** Build QR menu browsing, customization sheet, local cart, Active Table Hub, and service requests; test on your own phone!
8. **Step 8 — Billing, Split Payments, Audit Log & Gap-Free Invoices:** Implement `PAYMENT_IN_PROGRESS` lock, `record-payment`, `invoice_sequences`, `audit_logs`, `credit_notes`, and online Payment Gateway + Webhook verification in test mode.
9. **Step 9 — Owner Safety Tools (Stage 5):** Build Layer 1 stock auto-86, Tablet-Locked Attendance, Cash Drawer Shift Closing, and Daily/Audit Reports (then Layer 2 unit-converted Recipes & Batches).
10. **Step 10 — Customer Mobile App (`apps/mobile` via Expo):** Build the React Native screens pointing at the **already-tested** backend APIs, test via Expo Go on your phone, and prepare final deployment!

---

## 15. Exact API Request & Response Contracts (Reference Payloads)

### 15.1 `GET /api/v1/public/menu` (Response Shape)
- **Purpose:** Single lightweight payload consumed identically by Customer Mobile Web, Customer Expo App, and Staff POS Tablet.
- **Sample Payload:**
```json
{
  "restaurant": {
    "id": "rest_01",
    "name": "Spice Garden Bistro",
    "currency_code": "INR",
    "tax_inclusive_pricing": false,
    "is_open_now": true,
    "is_paused": false,
    "pause_message": null
  },
  "groups": [
    {
      "id": "grp_kitchen",
      "name": "Hot Kitchen",
      "sort_order": 1,
      "categories": [
        {
          "id": "cat_starters",
          "name": "Starters",
          "tax_slab": { "id": "tax_5", "name": "GST 5%", "total_rate_bps": 500 },
          "items": [
            {
              "id": "item_paneer",
              "item_code": "S04",
              "name": "Paneer Tikka",
              "description": "Charcoal-grilled cottage cheese marinated in spices.",
              "image_url": "https://res.cloudinary.com/.../paneer_400.webp",
              "base_price_minor": 26000,
              "dietary_type": "VEG",
              "allergen_tags": ["DAIRY"],
              "prep_time_minutes": 15,
              "is_bestseller": true,
              "is_in_stock": true,
              "modifier_groups": [
                {
                  "id": "mg_portion",
                  "name": "Portion Size",
                  "group_type": "VARIANT_SIZE",
                  "min_select": 1,
                  "max_select": 1,
                  "options": [
                    { "id": "opt_half", "name": "Half (4 pcs)", "price_delta_minor": 0, "is_in_stock": true },
                    { "id": "opt_full", "name": "Full (8 pcs)", "price_delta_minor": 14000, "is_in_stock": true }
                  ]
                },
                {
                  "id": "mg_addons",
                  "name": "Extra Dips",
                  "group_type": "ADD_ON",
                  "min_select": 0,
                  "max_select": 2,
                  "options": [
                    { "id": "opt_mint", "name": "Extra Mint Chutney", "price_delta_minor": 2500, "is_in_stock": true }
                  ]
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

### 15.2 `POST /api/v1/orders` (Request + Success + Out-of-Stock Error)
- **Request Body (Notice: Zero price fields sent by client!):**
```json
{
  "order_type": "DINE_IN",
  "table_token": "k9p2m7x4a1b8",
  "join_code": null,
  "device_token": "dev_9f8a7b6c5d4e",
  "attempt_id": "550e8400-e29b-41d4-a716-446655440000",
  "guest_name": "Rahul",
  "items": [
    {
      "menu_item_id": "item_paneer",
      "quantity": 1,
      "modifier_option_ids": ["opt_full", "opt_mint"],
      "cooking_note": "Make mild for kids"
    }
  ]
}
```
- **`201 Created` Response (Round 1 on Empty Table):**
```json
{
  "order": {
    "id": "ord_101",
    "order_number": "#104",
    "status": "WAITING_CONFIRMATION",
    "round_number": 1,
    "table_session_id": "sess_55",
    "subtotal_minor": 42500,
    "tax_total_minor": 2125,
    "grand_total_minor": 44625,
    "undo_deadline_at": "2026-12-16T10:40:30Z",
    "guest_session_token": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```
- **`409 Conflict` Response (Dish Sold Out 1 Minute Earlier):**
```json
{
  "error": {
    "code": "ITEM_OUT_OF_STOCK",
    "message": "1 item in your cart just sold out. Please update your cart.",
    "details": [{ "menu_item_id": "item_paneer", "name": "Paneer Tikka" }]
  }
}
```

### 15.3 `POST /api/v1/billing/sessions/:id/record-payment` (Split Payment + Gap-Free Invoice)
- **Request Body (Cashier records Split Cash + UPI at Counter):**
```json
{
  "payments": [
    { "method": "CASH", "amount_minor": 50000 },
    { "method": "UPI_COUNTER_QR", "amount_minor": 95000 }
  ],
  "customer_contact_for_receipt": "rahul@example.com"
}
```
- **`200 OK` Response (Table Auto-Closed + Invoice Issued):**
```json
{
  "session_status": "PAID_CLOSED",
  "table_reset_to": "EMPTY",
  "invoice": {
    "id": "inv_42",
    "invoice_number": "INV-2026-0042",
    "subtotal_minor": 138095,
    "discount_minor": 0,
    "tax_breakdown": [
      { "name": "CGST 2.5%", "amount_minor": 3452 },
      { "name": "SGST 2.5%", "amount_minor": 3453 }
    ],
    "grand_total_minor": 145000,
    "paid_total_minor": 145000,
    "issued_at": "2026-12-16T11:15:00Z"
  }
}
```

### 15.4 `POST /api/v1/inventory/purchases` (Unified Purchase + Unit Conversion + Batch)
- **Request Body (Bought 10 kg Cheese → Auto-converts to 10,000 g + Creates Batch):**
```json
{
  "supplier_id": "sup_dairy_01",
  "supplier_invoice_no": "DF-8892",
  "purchase_date": "2026-12-16",
  "status": "POSTED",
  "paid_amount_minor": 420000,
  "tax_minor": 0,
  "discount_minor": 0,
  "items": [
    {
      "raw_material_id": "rm_mozzarella",
      "entered_qty": 10,
      "entered_unit_id": "unit_kg",
      "unit_cost_minor": 42000,
      "batch_number": "MOZ-DEC16",
      "expiry_date": "2026-12-30"
    }
  ]
}
```

---

## 16. Database Indexing & Query Performance Rules

### 16.1 Essential PostgreSQL Indexes (Keep Rush Hour Under 50ms)
- **QR Lookup Index:** `CREATE UNIQUE INDEX idx_tables_qr_token ON tables(qr_token);`
  - *Why:* Every single QR scan starts by resolving `qr_token`; must be instant `O(1)` lookup.
- **Table Session Lookup Index:**
  - `CREATE INDEX idx_table_session_tables_lookup ON table_session_tables(table_id, table_session_id);`
  - *Why:* Speeds up QR table status lookups while supporting both merged tables (`Table 4 + Table 5`) and optional separate tabs on the same physical table (concurrency for primary tab creation is guarded via `SELECT ... FOR UPDATE` on the `tables` row).
- **Idempotency Constraint:** `CREATE UNIQUE INDEX idx_orders_attempt_id ON orders(attempt_id);`
  - *Why:* Rejects duplicate double-tap checkout requests instantaneously even under heavy concurrency.
- **Prisma Partial Index Note:**
  - Prisma `schema.prisma` does not natively express `WHERE ...` partial unique indexes (such as `idx_payments_gateway_id` below); append partial `CREATE UNIQUE INDEX ... WHERE ...` statements directly inside the generated `prisma/migrations/<timestamp>_init/migration.sql` file.
- **Live KDS & Staff Board Index:** `CREATE INDEX idx_orders_active_board ON orders(restaurant_id, status, created_at);`
  - *Why:* Staff Tablet and KDS poll/fetch active orders every few seconds; without this index, scanning 100,000 past historical orders slows down the kitchen screen!
- **Audit & Reports Date Range Index:**
  - `CREATE INDEX idx_invoices_issued ON invoices(restaurant_id, issued_at);`
  - `CREATE INDEX idx_audit_logs_date ON audit_logs(restaurant_id, created_at);`
  - `CREATE INDEX idx_stock_movements_mat ON stock_movements(raw_material_id, created_at);`
  - *Why:* Keeps `Daily Closing`, `Tax Register`, and `Stock History` exports fast even after 1+ year of restaurant operation.
- **Webhook Deduplication Index:** `CREATE UNIQUE INDEX idx_payments_gateway_id ON payments(gateway_payment_id) WHERE gateway_payment_id IS NOT NULL;`
  - *Why:* Payment gateways retry webhooks automatically if a server responds slowly; this unique index ensures the same online payment can never be credited twice.

---

## 17. Payment Gateway Webhook & Refund Lifecycle

### 17.1 Online Payment Execution Flow (Zero-Trust Verification)
- **Step 1 — Initiate Payment:**
  - Customer taps `Pay Online` on Table 5 (`₹1,450`) or Takeaway Checkout (`₹350`).
  - Backend locks `TableSession` to `PAYMENT_IN_PROGRESS` (for Dine-In) and calls Razorpay/Stripe `Orders API` with exact `amount_minor` computed on the server.
  - Backend inserts a `payments` row with `status: 'PENDING'` and `gateway_order_id`, then returns `gateway_order_id` + public key to Web/App.
- **Step 2 — Customer Pays in Gateway Modal:**
  - Customer completes UPI/Card payment inside Razorpay/Stripe sheet.
  - Note: Even if the customer's browser crashes or Wi-Fi drops right after paying in their UPI app, Step 3 still saves the day!
- **Step 3 — Gateway Webhook Arrives (`POST /api/v1/webhooks/payments`):**
  - Gateway sends `payment.captured` event directly to our Backend URL.
  - Backend verifies the `X-Razorpay-Signature` (or `Stripe-Signature`) using `PAYMENT_WEBHOOK_SECRET` against the **raw request body** (rejects forged requests with `401`).
  - Inside `prisma.$transaction`:
    - Looks up `payments` by `gateway_order_id`; exits `200 OK` immediately if `gateway_payment_id` was already processed (idempotency!).
    - Marks `Payment` as `CAPTURED` with `paid_at`.
    - For `DINE_IN`: Issues gap-free `Invoice`, updates `TableSession` to `PAID_CLOSED`, resets Table to `EMPTY`, and emits `session:closed` via Socket.io.
    - For `TAKEAWAY`: Issues gap-free `Invoice`, assigns Pickup Token `#T-104`, moves Order to `SENT_TO_KITCHEN`, deducts countable stock, and emits `kds:ticket_created`.
- **Step 4 — Abandoned Payment Auto-Unlock:**
  - If a Dine-In guest taps `Pay Online`, closes the Razorpay/Stripe popup without paying, and wants to order dessert instead:
    - Frontend calls `POST /api/v1/billing/sessions/:id/cancel-payment` → Backend checks no `CAPTURED` payment exists and unlocks `TableSession` back to `OPEN`.
    - Safety Net: A background job checks `PAYMENT_IN_PROGRESS` sessions older than `15 minutes` with no captured payment and safely unlocks them back to `OPEN` (or lets Waiter click `Unlock Table` on Staff Tablet).

### 17.2 Refund & Credit Note Flow
- Manager opens a paid Invoice in `/admin/history` or `/staff` → clicks **`Issue Refund`**, enters Manager PIN, picks `Full` or `Partial (₹ amount)`, and selects mandatory `Reason`.
- Inside a database transaction:
  - Validates `refund_amount_minor <= original_invoice.grand_total_minor - previous_refunds`.
  - If original payment was Online (`UPI_ONLINE` / `CARD_ONLINE`), calls Gateway Refunds API; if `CASH`, instructs drawer payout deduction.
  - Creates sequential `CreditNote` (`CN-2026-0001`) linked to `original_invoice_id` + calculates proportional reversed tax (`tax_reversed_minor`).
  - Writes immutable `REFUND_ISSUED` entry to `audit_logs`.

---

## 18. Cross-Platform Implementation Notes & Stage 6 Hooks

### 18.1 Browser & Mobile Implementation Quirks to Handle Upfront
- **Browser Audio Chime Policy (Staff Tablet & KDS):**
  - Chrome/Safari block automatic sound playback (`audio.play()`) until a human has clicked on the page at least once!
  - **Required Fix:** When Staff/KDS opens `/staff` or `/kds`, show a clear 1-tap welcome button **`Tap to Enable Sound Alerts & Start Shift`** (or trigger sound unlock on PIN login) so order chimes always ring loudly!
- **Mobile QR Deep Linking (`apps/mobile` Expo + `apps/web` Next.js):**
  - Table QR encodes `https://yourrestaurant.com/t/k9p2m7x4a1b8`.
  - Configure `/.well-known/apple-app-site-association` (iOS Universal Links) and `/.well-known/assetlinks.json` (Android App Links) on `apps/web`:
    - If customer has **no app** → opens `apps/web` instant mobile webpage in < 2s.
    - If customer **has Expo Mobile App** → OS opens the exact Table 5 screen directly inside `apps/mobile`.
- **Expo Local Cart & Device Token Storage:**
  - Web stores cart & `device_token` in `localStorage`; Mobile App stores them in `@react-native-async-storage/async-storage` via a tiny wrapper interface with identical method names (`getCart()`, `saveCart()`).

### 18.2 Exact Additions When Activating Stage 6 (Home Delivery) Later
- **New Tables to Add (Zero changes to Dine-In tables!):**
  - `customers`: `id`, `phone` (unique, OTP verified), `full_name`, `cod_blocked_until`, `failed_cod_count`.
  - `customer_addresses`: `id`, `customer_id`, `label` (`Home`/`Work`), `address_line`, `landmark`, `lat`, `lng`.
  - `delivery_assignments`: `id`, `order_id`, `rider_staff_id`, `status` (`ASSIGNED`, `PICKED_UP`, `OUT_FOR_DELIVERY`, `DELIVERED`), `delivery_otp_hash`, `last_lat`, `last_lng`, `cod_collected_minor`.
- **Extending `restaurants`:** Add `restaurant_lat`, `restaurant_lng`, `delivery_radius_km`, `base_delivery_fee_minor`, `free_delivery_above_minor`, `packaging_fee_minor`, `max_cod_amount_minor`.
- **Multi-Branch Future Hook:**
  - Because **every core table already has `restaurant_id`**, expanding to 5 branches later only requires adding a `branches` / `organizations` parent table and assigning `staff_users` a list of `branch_ids`—zero schema rewrite needed on orders, menus, invoices, or inventory!
