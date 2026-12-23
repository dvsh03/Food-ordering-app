# Product Requirements Document (PRD)
# Cross-Platform In-Restaurant Food Ordering & Management Platform

- **Document Version:** 1.0
- **Date:** December 10, 2026
- **Project Scope:** Single-Restaurant MVP First (Built for Future Home Delivery & Multi-Branch Expansion)
- **Target Platforms:** Customer Mobile Web (QR Browser), Customer Website, Customer Mobile App (iOS & Android), Staff/Counter Tablet Web App, Kitchen Display System (KDS), Owner Admin Web Portal
- **Document Style:** Plain-English, Bullet-Point Specification (Beginner & Intern Friendly)

---

## Table of Contents
- [1. Executive Summary & Vision](#1-executive-summary--vision)
- [2. Product Phasing & Scope Strategy](#2-product-phasing--scope-strategy)
- [3. User Personas & Role-Based Access Control (RBAC)](#3-user-personas--role-based-access-control-rbac)
- [4. Platform Surfaces & Complete Screen Inventory](#4-platform-surfaces--complete-screen-inventory)
- [5. Stage 1: Restaurant, Staff, Menu & Table Setup](#5-stage-1-restaurant-staff-menu--table-setup)
- [6. Stage 2: Customer Entry, Table Sessions & Menu Browsing](#6-stage-2-customer-entry-table-sessions--menu-browsing)
- [7. Stage 3: Safe Checkout, Prank Blocking, Approval & Kitchen (KDS)](#7-stage-3-safe-checkout-prank-blocking-approval--kitchen-kds)
- [8. Stage 4: Multi-Round Dining, Anti-Theft Audits, Billing & Payments](#8-stage-4-multi-round-dining-anti-theft-audits-billing--payments)
- [9. Stage 5: Owner Tools (Inventory, Attendance & Reporting)](#9-stage-5-owner-tools-inventory-attendance--reporting)
- [10. Stage 6: Future Expansion (Order From Home & Delivery)](#10-stage-6-future-expansion-order-from-home--delivery)
- [11. Non-Functional Requirements & Engineering Rules](#11-non-functional-requirements--engineering-rules)
- [12. Competitive Lessons Learned (Orgnyz Audit)](#12-competitive-lessons-learned-orgnyz-audit)
- [13. Launch Readiness Checklist & Success Metrics (KPIs)](#13-launch-readiness-checklist--success-metrics-kpis)
- [14. Step-by-Step User Journeys & Real-Life Edge-Case Playbook](#14-step-by-step-user-journeys--real-life-edge-case-playbook)
- [15. Operational Acceptance Criteria (QA Test Scenarios)](#15-operational-acceptance-criteria-qa-test-scenarios)

---

## 1. Executive Summary & Vision

### 1.1 What We Are Building
- A single-restaurant, cross-platform food ordering and restaurant operations system powered by **one central backend ("Brain")** and **one shared database**.
- Designed first for customers **already inside the restaurant** (Dine-In via Table QR codes and Takeaway at the counter).
- Built with clean architectural hooks so **Order From Home & Home Delivery** (Stage 6) and **Multi-Branch Chains** can be added later without rewriting the core platform.

### 1.2 Core Problem Being Solved
- **For Seated Customers:**
  - Eliminates waiting 10–15 minutes just to wave down a waiter for a menu, add another naan, or ask for the bill.
  - Allows browsing high-clarity menus with veg/non-veg filters, allergens, customizations, and live cooking progress without forcing an app download.
- **For Restaurant Staff & Kitchen:**
  - Stops paper ticket loss, misheard customizations, and kitchen chaos by routing digital tickets straight to the Kitchen Display System (KDS).
  - Prevents prank QR orders from outside the restaurant using table sessions, group join codes, and human confirmation gates.
- **For Restaurant Owners (Even Out of Town):**
  - Stops silent staff theft by logging every void, discount, cancellation, and cash drawer count with staff ID, timestamp, and reason.
  - Tracks staff attendance securely using an in-shop counter tablet so staff cannot fake check-ins from home.
  - Tracks inventory from simple item counts (v1) up to full unit-converted ingredient recipes and FIFO expiry batches (v1.5/v2).

### 1.3 Why This Beats Traditional POS Tools (Like Orgnyz)
- **True Self-Ordering (Not View-Only QR):** Unlike POS tools whose QR code only displays a static menu, our QR code lets guests build carts, order in rounds, call waiters, and pay bills directly.
- **Complete Audit Accountability:** Never hides or skips who cancelled an order, who removed a dish after cooking, or who gave a discount.
- **Accurate Accounting:** Assigns tax invoice numbers only when billing/payment happens (no sequence gaps), records split payments (`Cash + UPI`), tracks refunds/credit notes, and locks bills against silent post-payment edits.

---

## 2. Product Phasing & Scope Strategy

### 2.1 Milestone 1: Core Restaurant MVP (Build First)
- Central Backend API & Relational Database.
- Owner Setup: Restaurant profile, multi-rate tax config, flexible operating hours, floors/tables, per-table secure QR codes, menu categories/items/modifier groups.
- Staff Roles & Quick 4-Digit PIN Switching on shared restaurant tablets.
- Customer Dine-In QR Flow (Website + App): View menu, customize dishes, persistent local cart, send orders, prank-blocking human approval gate, multi-round Open Table Tab (`Option B`), call waiter buttons, view live status, pay at end (Cash/Card at counter recorded by staff + basic online payment).
- Customer Takeaway Flow: Counter/app takeaway ordering with **pay-upfront** rule and Pickup Token (`#T-101`).
- Kitchen Display System (KDS): Ticket cards, SLA color timers, highlighted kitchen notes, category/station filtering, item-level `Cooking / Ready / Served` updates.
- Basic Inventory (Layer 1): Countable stock items (drinks/cans) + manual `In Stock / Out of Stock` toggles.
- Core Anti-Theft Audit Log: Mandatory reasons + Manager PIN for voids, post-approval cancellations, and discounts.
- Basic Daily Closing & Sales Summary Report.

### 2.2 Milestone 2: Owner Peace-of-Mind & Online Payments
- Live Online Payment Gateway Integration (UPI / Card / Wallets via verified backend webhooks).
- Split Payment Support (e.g., partial Cash + partial UPI on one table session).
- Refund & Credit Note Workflow tied cleanly to original invoices.
- Tablet-Only Staff Attendance & Shift Tracking (Present / Late / Absent / Photo Check-In).
- Cash Drawer Shift Reconciliation (Opening Float, Cash Sales, Pay-ins/Pay-outs, Actual Drawer Count, Variance).
- Customer Meal Rating (1–5 stars) & Optional OTP-verified Digital Receipts.

### 2.3 Milestone 3: Full Kitchen Ingredient Inventory
- Raw Material Catalog with **Automatic Unit Conversion** (`kg ↔ g`, `L ↔ ml`, `dozen ↔ pc`).
- Supplier Directory & Purchase Entries (with Supplier Invoice #, Batch #, Unit Cost, Tax/Discount, Payment Status).
- Dish + Add-On + Sub-Recipe Mapping (e.g., `Pizza + Extra Cheese` deducts exact grams of cheese).
- FIFO Expiry Batch Tracker & Low-Stock Auto-`Sold Out` Alerts.
- Wastage/Spoilage/Staff Meal Tracking with Batch Links & Nightly Physical Stock Audits.
- Menu Profitability / COGS Margin Reports.

### 2.4 Milestone 4: Order From Home & Home Delivery (Stage 6)
- Phone OTP Customer Authentication & Saved Addresses with Map Pins.
- Delivery Radius / Geofencing & Distance-Based Delivery Fees.
- COD Fraud Rules (Order caps, OTP check, blocklist).
- `available_for_delivery` Menu Flag & Packaging Charges.
- Rider Dispatch & Dedicated Rider Mobile App (GPS tracking + Delivery OTP).

### 2.5 Explicit Out-of-Scope Items for MVP (Intentional Cuts)
- **No "Reorder" Button in v1:** Excluded deliberately to prevent 8 major edge cases (deleted dishes, changed mandatory modifiers, silent price jumps, wrong table context, unverified phone history leaks, group-bill pollution, stale birthday notes, and partial side-item carts). Customers order fresh each visit.
- **No Live GPS Map Tracking in v1:** Not needed when guests are already seated inside the restaurant.
- **No Loyalty Points, Wallets, or Referral Engine in v1:** Keeps checkout and accounting simple until core dining flows are rock-solid.
- **No Third-Party Aggregator Sync (Swiggy/Zomato) in v1:** Focuses 100% on direct zero-commission in-restaurant ordering first.
- **No AI Chatbot / AI DNA Reports in v1:** Avoids misleading reports on low-data restaurants and avoids extra LLM costs.

---

## 3. User Personas & Role-Based Access Control (RBAC)

### 3.1 Customer Personas (External)
- **Seated Dine-In Guest (Unregistered / Fast Guest):**
  - **Device:** Personal smartphone browser (via Table QR scan) or Customer Mobile App.
  - **Login Requirement:** None required to browse or order; protected by Table Session + Human Approval + Group Join Code.
  - **Optional Verification:** Phone OTP / Email only if requesting digital receipt history afterward.
  - **Capabilities:**
    - View menu, filters, allergen tags, and stock availability.
    - Customize dishes and manage local cart.
    - Place Round 1, Round 2, Round 3 orders onto Table Session.
    - Cancel unapproved orders (or within 30s grace timer) and request cancellation once cooking.
    - Send quick table service pings (`Call Waiter`, `Water`, `Bring Bill`).
    - View live kitchen progress and running table bill.
    - Pay full bill online or request cash/card settlement at table.
- **Takeaway / Counter Customer:**
  - **Device:** Personal phone (Counter QR / Website / Mobile App).
  - **Login Requirement:** Name + Phone Number required at checkout (so counter staff can verify and call their name/token).
  - **Capabilities:**
    - Browse Takeaway menu.
    - Pay upfront online or reserve for immediate counter payment.
    - Track Pickup Token (`#T-104`) status (`Waiting Payment → Cooking → Ready for Pickup → Completed`).

### 3.2 Restaurant Staff Personas (Internal — Single Branch Scope)
- **Waiter / Server / Counter Cashier:**
  - **Device:** Shared Restaurant Counter Tablet or Handheld Waiter Tablet (Browser / PWA).
  - **Authentication:** Tablet logged into restaurant once by Manager; Waiter selects their name and enters a **4-digit Staff PIN**.
  - **Scope Options:** Can be assigned to specific floor/tables OR `"All Tables"` (must allow quick manager override or multi-waiter access so breaks never block service!).
  - **Capabilities:**
    - Clock-In / Clock-Out on Counter Tablet (Attendance).
    - View floor plan & table statuses (`Empty`, `Pending Approval`, `Open`, `Payment Pending`).
    - Approve or Reject (`Prank / Table Empty`) first-time Table QR orders.
    - Add verbal orders for non-smartphone guests directly to any open Table Session.
    - Move Table Session (e.g., `Table 5 → Table 9`) or Merge Tables (`Table 4 + Table 5`).
    - Mark individual dishes or orders `Served`.
    - Receive `Call Waiter / Water / Bill` alerts and mark them resolved.
    - Collect Cash/Card/UPI at table or counter, record Split Payments, and close paid sessions.
    - Cannot delete finalized bills, change menu prices, or view owner profit/audit analytics.
- **Kitchen Staff / Line Cook / Expo:**
  - **Device:** Mounted Kitchen Display Screen (KDS Tablet / Monitor).
  - **Authentication:** Shared Kitchen Screen logged in once; cooks tap action buttons (optionally tied to Staff PIN for accountability).
  - **Scope Options:** Filtered by assigned Kitchen Stations / Menu Categories (e.g., `Hot Kitchen`, `Bar & Drinks`, `Bakery/Desserts`).
  - **Capabilities:**
    - View incoming approved orders sorted by age/SLA timer.
    - Mark individual items or whole tickets `Preparing` → `Ready`.
    - Recall recently completed tickets (in case a cook bumped a ticket by mistake).
    - Flip a dish's quick `Out of Stock` switch immediately if an ingredient runs out mid-shift.
    - Cannot view bills, payments, customer phone numbers, or edit prices.
- **Restaurant Manager / Owner (Super Admin for Single Restaurant):**
  - **Device:** Laptop / Desktop / Tablet Admin Web Portal (accessible inside restaurant or remotely while out of town).
  - **Authentication:** Email + Strong Password (+ optional 2FA) for Web Portal; plus a **Manager Override PIN** for sensitive POS actions (voids, discounts, refunds).
  - **Capabilities:**
    - Full access to Restaurant Settings, Tax Slabs, Operating Hours, Tables, QR Generation, Menu & Modifier Builder.
    - Create/edit/deactivate Staff accounts, assign roles/stations/PINs, and set weekly attendance shifts.
    - Approve post-cooking cancellations, void served items (with mandatory reason), apply manual discounts, and issue Refunds / Credit Notes.
    - Open/Close Cash Drawer Shifts and verify physical cash counts.
    - Manage Inventory (Layers 1 & 2), Suppliers, Purchases, Expiry Batches, Wastage, and Stock Audits.
    - View all Reports, Staff Attendance logs, and Anti-Theft Audit Logs.

### 3.3 Future Role Hooks (Reserved in Database — Not Active in v1)
- `rider`: Delivery driver using Rider App (Stage 6).
- `regional_manager`: Oversees multiple branches (Future multi-branch phase).
- `hq_specialist`: Corporate menu/finance/support admin (Future multi-branch phase).

### 3.4 Simplified Role Permission Matrix
| Action / Capability | Guest / Customer | Waiter / Cashier | Kitchen (KDS) | Manager / Owner |
| :--- | :---: | :---: | :---: | :---: |
| Browse Menu & Customize | Yes | Yes | View Only | Yes |
| Place Dine-In / Takeaway Order | Yes | Yes (for guests) | No | Yes |
| Approve First Table Order (Anti-Prank) | No | Yes | No | Yes |
| View Kitchen Tickets & Bump Status | No | Status View | Yes | Yes |
| Toggle Dish `Out of Stock` | No | No | Yes | Yes |
| Move / Merge Tables | No | Yes | No | Yes |
| Record Payments & Split Bills | Pay Online | Record Cash/Card | No | Yes |
| Void Served Item / Manual Discount / Refund | No | Request Only | No | Yes (with Reason) |
| Edit Menu Prices / Taxes / Staff / Hours | No | No | No | Yes |
| View Attendance, Reports & Audit Logs | No | Own Clock-In Only | Own Clock-In Only | Yes |

---

## 4. Platform Surfaces & Complete Screen Inventory

### 4.1 Customer Mobile Web & Customer Mobile App
- **Screen C1 — Entry / Mode Chooser:** Shown when visiting root URL/app without table QR (`I'm at a Table` vs. `Takeaway / Self-Pickup`).
- **Screen C2 — Menu & Discovery Page:** Store open/closed banner, Table badge (`Ordering at Table 5`), search bar, `Veg Only` / `Spicy` / `Bestseller` chips, sticky categories, dish cards with `Sold Out` state.
- **Screen C3 — Dish Customization Sheet / Modal:** Large photo, description, allergen tags, prep time, required radio groups, optional checkbox add-ons, kitchen note input, live price button.
- **Screen C4 — Cart & Checkout Review:** Item list with customizations & notes, `+ / -` quantity steppers, tax breakdown, payment mode (`Pay at End` for Dine-In vs `Pay Online / Pay at Counter` for Takeaway), Takeaway Name/Phone inputs, `Place Order` button.
- **Screen C5 — Active Table Hub (`DINE_IN`) / Token Screen (`TAKEAWAY`):**
  - Displays Group Join Code (`Share code 4829 with friends at your table`).
  - Lists every Round (`Waiting Confirmation`, `Cooking`, `Ready`, `Served`) with `Cancel` / `Request Cancel` controls.
  - Quick help buttons (`Call Waiter`, `Need Water`, `Bring Bill`).
  - `+ Order More Food` button & `View & Pay Bill` button.
- **Screen C6 — Group Join Prompt:** Shown when Friend #2 scans an already-`OPEN` table QR (`Enter 4-digit code from your friend` or `Start Separate Bill`).
- **Screen C7 — Final Bill & Payment Screen:** Itemized rounds + waiter-added items + discounts + itemized tax breakdown + equal-split helper calculator + `Pay Online` / `Pay Cash or Card at Table`.
- **Screen C8 — Receipt & Feedback Screen:** Payment confirmation, optional email/phone for receipt delivery, 1–5 star meal rating.

### 4.2 Staff & Counter Tablet Interface
- **Screen S1 — Staff PIN Lock / Quick Switcher & Attendance Clock-In:** Tap name + 4-digit PIN; separate `Clock In / Clock Out` tab with optional camera snapshot.
- **Screen S2 — Floor Plan & Live Tables View:** Visual grid grouped by floor/zone (`Main Floor`, `Patio`) showing seat count, table state color (`Empty`, `Pending Approval`, `Open`, `Payment Requested`), running bill amount, and idle-time warnings.
- **Screen S3 — Approval & Alert Inbox:** Loud chime queue for:
  - First-time table QR approvals (`Approve` / `Reject: Table Empty`).
  - Takeaway `Pay at Counter` cash confirmations.
  - Customer `Call Waiter / Water / Bill` requests.
  - Customer post-cooking `Cancellation Requests`.
- **Screen S4 — Staff Table Detail & Manual Order Entry:** View all rounds on Table 5, add verbal items for guests without phones, `Move Table`, `Merge Tables`, `Void Item` (Manager PIN + reason), `Apply Discount` (Manager PIN + reason).
- **Screen S5 — Billing, Split Payment & Cash Drawer Screen:** Record single or split payments (`Cash + UPI + Card`), assign Legal Tax Invoice Number, print receipt, issue Refund / Credit Note (Manager PIN), and Open/Close Cash Drawer Shift.

### 4.3 Kitchen Display System (KDS)
- **Screen K1 — Live Ticket Board:** Color-coded ticket cards (`TABLE 5`, `TAKEAWAY #T-104`), station filter tabs (`All`, `Kitchen`, `Bar/Drinks`, `Desserts`), live SLA timers (`0–10m` green, `10–20m` amber, `20m+` red), allergy/note highlights, item-level & ticket-level `Start Cooking` / `Ready` buttons.
- **Screen K2 — Completed / Recall Tickets Drawer:** Last 20 completed tickets with 1-tap `Recall to Active` for accidental bumps.
- **Screen K3 — Quick 86 (`Out of Stock`) Panel:** Fast toggle list for cooks to mark an item `Sold Out` without leaving the kitchen.

### 4.4 Owner Admin & Reporting Portal (Web)
- **Screen A1 — Clean Onboarding Wizard (First-Time Setup):** Step-by-step setup with zero premature red errors.
- **Screen A2 — Owner Live Overview (`/dashboard`):** Today's sales (Cash vs. Digital), active tables, delayed orders, low-stock alerts, staff attendance summary, and red-flag void/discount count.
- **Screen A3 — Menu, Modifier & Table QR Manager:** Categories, Items, Modifier Groups, Floors/Tables, Printable QR PDF generator.
- **Screen A4 — Staff, Roles & Attendance Manager:** Staff profiles, PINs, weekly shifts, daily attendance log, late/absent alerts.
- **Screen A5 — Inventory Manager (Layers 1 & 2):** Raw Materials, Units/Conversions, Suppliers, Purchases, Recipes, Expiry Batches, Wastage/Usage, Stock Audits.
- **Screen A6 — Reports & Audit Center:** `Daily Closing`, `Sales & Menu Analysis` (with COGS), `Discounts, Voids & Refunds Audit`, `Tax & Invoice Register`, `Order History` (filterable by customer/staff/payment), and `PDF / Excel` exports.
- **Screen A7 — Restaurant Settings:** Hours (including past midnight & split shifts), Tax Slabs, Payment Gateway Keys, Printer Pairing, Operational Switches (`Emergency Pause`, `Auto-approve follow-up rounds`).

---

## 5. Stage 1: Restaurant, Staff, Menu & Table Setup

### 5.1 First-Time Onboarding & Store Profile
- **Goal:** Allow the Owner to configure the restaurant cleanly in under 10 minutes without getting blocked or seeing false error messages.
- **Validation UX Rules (Lesson from Orgnyz):**
  - Never show red error text on untouched fields when a page loads (`validate on blur or submit`, never on mount).
  - Do not poll order/limit/dashboard APIs in the background while onboarding is incomplete (eliminates unnecessary `403`/`409`/`500` errors).
- **Profile Fields:**
  - Restaurant Name, Restaurant Type (`Fine Dining`, `Casual Dining`, `Fast Food / QSR`, `Café`, `Cloud Kitchen`, `Bakery`, `Bar / Lounge`, `Food Truck`).
  - Country, State, City (searchable dropdowns accepting both keyboard typing and click selection), Postal Code, and Phone Number (validated according to selected Country, using standard `tel` input—never number spinners).
  - Logo Upload (JPG/PNG/WebP, max 2 MB, stored in Cloud Object Storage), Brand Primary Color Picker, Currency (auto-selected from Country).
  - Financial Year Start Day (`1` to `31`, fixing missing `31` bug) and Month.

### 5.2 Tax & Legal Registration Configuration
- **Sub-Problem:** Different countries and food categories have different tax rules; flat single-rate taxes fail real audits.
- **Plain-English Solution:**
  - Support **Tax-Inclusive** pricing (menu price already includes tax) OR **Tax-Exclusive** pricing (tax added on top at checkout).
  - Support **Tax Components** (e.g., India GST splits automatically into `CGST 2.5% + SGST 2.5%`).
  - Support **Category / Item Tax Slabs** (e.g., `5%` for food vs. `18%` for packaged beverages/alcohol).
  - Support Optional Govt Registration Numbers (GSTIN, FSSAI / Health Permit, Trade License) printed automatically on final invoices.

### 5.3 Operating Hours & Emergency Pause
- **Sub-Problem:** Restaurants often stay open past midnight (`11:00 AM – 2:00 AM`) or close for an afternoon break (`12:00 PM – 3:30 PM`, `6:30 PM – 11:30 PM`).
- **Plain-English Solution:**
  - Weekly schedule (Monday–Sunday) supporting **multiple time slots per day** (e.g., Lunch shift + Dinner shift) and **post-midnight closing times** (`next day 02:00 AM`).
  - Include a **"Copy Monday hours to all days"** 1-click shortcut.
  - **Master Emergency Pause Switch:**
    - Instant toggle in both Owner Portal and Staff Counter Tablet: `"Pause All New Orders"` (optional auto-resume timer like `Pause for 30 mins / 1 hour / Rest of Today`).
    - Optional custom message shown to customers (e.g., `"Kitchen experiencing heavy rush — ordering resumes in 20 mins"`).

### 5.4 Menu Architecture (Groups, Categories, Items & Modifiers)
- **4-Layer Menu Structure:**
  - **Layer 1 — Kitchen Stations / Groups:** Broad groupings (`Hot Kitchen`, `Bar & Drinks`, `Desserts & Bakery`) used for top-level navigation and **KOT routing**.
  - **Layer 2 — Categories:** Ordered folders inside groups (`Starters`, `Curries`, `Breads`, `Cold Beverages`) with drag-and-drop sort order and optional Category Tax Slab.
  - **Layer 3 — Menu Items (Dishes):**
    - Dish Name, Short Description, Item Code (for fast staff search like `B12`), High-res Photo URL.
    - Base Price (stored in integer minor units, e.g., paise/cents).
    - Dietary Tags: `Veg`, `Non-Veg`, `Egg`, `Vegan`, `Jain`, plus Allergen Tags (`Nuts`, `Dairy`, `Gluten`, `Shellfish`).
    - Estimated Prep Time (minutes) and `Is Bestseller` badge.
    - Stock Mode: `Unlimited (Manual Toggle)` OR `Countable Quantity` (e.g., `24 cans`).
    - Quick Switches: `In Stock / Out of Stock` and `Active / Hidden`.
    - **Future Hook:** `available_for_delivery` boolean (`true` by default; `false` for items like sizzling brownies that shouldn't be delivered in Stage 6).
  - **Layer 4 — Reusable Modifier Groups (Fixes Orgnyz Copy-Paste Bug):**
    - Separate **Size/Variant Groups** from **Add-On Groups** cleanly with accurate labels and placeholders.
    - Each Modifier Group defines:
      - `Group Name` (e.g., `"Choose Crust"`, `"Extra Toppings"`).
      - `Selection Type`: `Single Choice (Radio)` or `Multiple Choice (Checkboxes)`.
      - `Min Required` (e.g., `1` for mandatory size, `0` for optional toppings) and `Max Allowed` (e.g., `1` or `5`).
      - Option Rows: Option Name + Extra Price (`+₹0`, `+₹40`) + `In Stock` toggle + optional Recipe link (Milestone 3).
- **Price Change Rule:**
  - Updating a dish or modifier price immediately updates the Customer Web/App on next menu fetch, while **never altering** open/past order receipts already frozen in the database.

### 5.5 Floors, Tables & Secure QR Code Generation
- **Floor / Zone Setup:**
  - Create zones (`Main Hall`, `AC Section`, `Patio`, `Rooftop`).
  - Add tables inside each zone with `Table Name/Number` (e.g., `T-01` or `Table 5`), `Seat Capacity` (e.g., `4 seats`), and `Active / Inactive` toggle.
- **Opaque Anti-Guess QR Links:**
  - Never use predictable URLs like `yourapp.com/?table=5` (prevents outsiders from typing `?table=6`, `?table=7` in a browser).
  - Generate an unguessable random public token per table (e.g., `yourapp.com/t/k9p2m7x4`).
  - Provide 1-click **"Download Printable QR Card (PNG/PDF)"** showing Restaurant Logo, Table Name (`Table 5`), and QR Code—plus a separate **"Takeaway Counter QR"** poster (`yourapp.com/takeaway`).
  - Include a **"Regenerate Table QR Token"** button in case a table sticker is damaged or compromised.

### 5.6 Staff Setup, Terminal PINs & Settings Persistence
- **Staff Creation:**
  - Owner creates staff records with: Full Name, Role (`Manager`, `Waiter/Cashier`, `Kitchen`), optional Email (only required for Managers who log into the remote Admin Portal), **4-digit Terminal PIN** (hashed in DB), Assigned Kitchen Station (for Kitchen role), Assigned Floor/Tables (for Waiter role, with `"All Tables"` option), and Weekly Shift Schedule.
- **Shared Tablet Flow:**
  - Manager logs into the Counter Tablet once with Email + Password (device session).
  - Staff switch operators in 2 seconds by tapping their name + entering their 4-digit PIN (every order approval, cash collection, and void is tagged to that exact staff member).
- **Persistence Guarantee (Lesson from Orgnyz):**
  - Every settings toggle (`Enable KDS`, `Auto-Approve Follow-up Rounds`, `Print KOT`) saves atomically to the database and reloads identically on browser refresh without stale sidebar state.

---

## 6. Stage 2: Customer Entry, Table Sessions & Menu Browsing

### 6.1 Entry Flows & Zero-Friction Access
- **Dine-In Entry (Scanning Table QR):**
  - Customer points any phone camera at Table 5's QR sticker → opens `yourapp.com/t/k9p2m7x4` directly in the mobile browser (no mandatory app store download).
  - If the user already has the Customer Mobile App installed, universal/deep links open the exact same table screen inside the app.
  - Display a clear top header badge: **`You are ordering for: Table 5 (Main Hall)`** so customers always feel confident.
- **Takeaway Entry:**
  - Customer scans the Counter Takeaway QR (`yourapp.com/takeaway`) OR opens the website/app homepage and taps **`Takeaway / Self-Pickup`**.
  - Top header badge switches to: **`Takeaway Order — Pickup at Counter`**.
- **No Forced Account Wall:**
  - Never force email/password registration before browsing or ordering.
  - Guest phone browser stores an anonymous `device_token` in local storage to link their session safely.

### 6.2 Real-Life Table Session Lifecycle (Detailed Problem 2.2 Solution)
- **Rule 1 — Never Block Menu Browsing:**
  - Even if Table 5 is currently marked `EMPTY` in the staff system, scanning Table 5's QR **always loads the menu right away** so hungry guests are never blocked waiting for a busy waiter.
- **Rule 2 — Auto-Open Table via Human Approval Gate:**
  - When the first guest at an `EMPTY` Table 5 taps `Place Order`, the backend creates a pending `TableSession` (`Status: PENDING_OPEN`) and alerts the Staff Tablet.
  - Once a waiter glances at Table 5 and taps **`Confirm Guests Seated`**, the `TableSession` flips to **`OPEN`**, generates a random 4-digit **`Group Join Code`** (e.g., `4829`), and sends Round 1 to the kitchen.
  - If Table 5 is actually empty (a prank scan from home!), waiter taps **`Reject (Table Empty)`** in 1 tap—kitchen never sees the ticket.
- **Rule 3 — Multiple Friends Ordering at the Same Table:**
  - Once `TableSession` is `OPEN`, the first guest's screen displays: `"Friends at your table? Share Join Code: 4829"`.
  - When Friend #2 scans Table 5's QR, the app detects Table 5 already has an `OPEN` session and shows two options:
    - **`Join Table 5 Bill`** → asks for the 4-digit Join Code `4829` (zero waiter effort; blocks pranksters at Table 2 from adding items to Table 5's bill!).
    - **`Start Separate Bill at Table 5`** → triggers a quick waiter confirmation (`"Allow a 2nd separate bill at Table 5?"`) for split-table diners.
  - Optional first-name tag per phone (`"Rahul"`, `"Priya"`) labels who added each dish on the shared table bill.
- **Rule 4 — Preventing Stale Sessions (Old Guests Left, New Guests Sat Down):**
  - **Auto-Close on Full Payment:** The instant Table 5's remaining bill balance hits `0` (`PAID`), the `TableSession` automatically switches to **`PAID_CLOSED`**, the Join Code expires immediately, and Table 5 resets to **`EMPTY`**.
  - **Idle Unpaid Table Alert:** If an `OPEN` session has no order or payment activity for 90 minutes, highlight Table 5 in yellow on the Staff Floor Plan: `"Idle 90m — Still seated?"`.
  - **Stale Session Prompt:** If a new phone scans an unpaid session older than 45 minutes without the Join Code, offer `"I'm a new guest at this table"` (notifies staff to verify/close old table).
- **Rule 5 — Moving & Merging Tables:**
  - **Move Table (`Table 5 → Table 9`):** Staff select `Move Table` → transfers the active `TableSession`, all kitchen tickets, and running bill to `Table 9`, and resets `Table 5` to `EMPTY`.
  - **Merge Tables (`Table 4 + Table 5`):** Staff select `Merge Tables` → links both tables to the same `TableSession`, so scanning either Table 4 or Table 5 QR joins the exact same group bill.

### 6.3 Store Open/Closed & Pause Checks
- **Real-Time Availability Check:**
  - Whenever the menu screen loads (and again at checkout), check: `(Current Time inside today's Operating Hours) AND (Emergency Pause Switch == OFF)`.
- **Graceful "View-Only" Fallback:**
  - If closed or paused, **never show a broken 404/error screen**.
  - Render the full menu with a sticky top banner (`"Kitchen is currently closed — Opens today at 11:00 AM"` or the manager's pause message) and disable all `+ Add` buttons.

### 6.4 Menu Browsing, Search & Availability Display
- **Navigation & Filtering:**
  - Sticky horizontal category tabs at top (`Starters`, `Mains`, `Breads`, `Drinks`) that auto-highlight while scrolling.
  - Instant search box (matches dish name, description, or tags).
  - 1-tap filter chips: `Veg Only`, `Non-Veg`, `Vegan`, `Bestsellers`, `Hide Sold Out`.
- **Dish Card Information:**
  - Thumbnail photo, Dish Name, Veg/Non-Veg indicator dot (spelled `"Non-Veg"`, fixing `"No-Veg"` typo), short 2-line description, formatted price, allergen badges, and prep time hint (`~15m`).
- **Sold Out Handling:**
  - Items marked `Out of Stock` (or countable items at `0` remaining) stay visible in place, display a clear **`Sold Out`** badge, gray out slightly, and disable the **`+ Add`** button.

### 6.5 Dish Customization Popup
- **Interactive Selection Sheet:**
  - Opens when tapping any available dish with options (or tapping the card for full description).
  - Displays full photo, allergen warnings, and prep estimate.
  - Lists **Required Modifier Groups** first with clear red/amber `"Required — Pick 1"` badges; disables `"Add to Cart"` until all required minimums are satisfied.
  - Lists **Optional Add-On Groups** with clear `"Optional — Up to 5"` rules and `+₹` prices.
  - Includes a **`Special Cooking Instructions`** input (max 120 characters, e.g., `"Less spicy, no onions"`).
  - Live button updates dynamically: **`Add 1 to Cart — ₹340`**.

### 6.6 Persistent Local Cart Rules
- **Persistence Across Reloads:**
  - Every cart update immediately saves to `localStorage` (Web) or `AsyncStorage/SQLite` (Mobile App) tagged with `restaurant_id`, `order_type`, and `table_token`.
- **Distinct Cart Line Rule:**
  - Two items merge quantity (`1 → 2`) **only if** `menu_item_id`, `sorted_modifier_option_ids`, and `cooking_note` match 100%.
  - Example: `Burger (No Onion)` and `Burger (Extra Cheese)` stay as **two separate cart lines**.
- **Mode Switch Guard:**
  - If a customer built a `TAKEAWAY` cart and then scans a `TABLE 5` QR code, prompt: `"Switch cart to Dine-In at Table 5? [Yes, Update Mode] [Clear Cart]"`.

---

## 7. Stage 3: Safe Checkout, Prank Blocking, Approval & Kitchen (KDS)

### 7.1 Server-Side Validation & Idempotency (Never Trust the Client)
- **Rule 1 — Client Sends IDs Only:**
  - Phone/browser sends `{ mode, table_token, attempt_id, items: [{ menu_item_id, modifier_option_ids, qty, note }] }`.
  - Client **never** sends item prices, tax rates, or total amounts for billing calculation.
- **Rule 2 — Server Re-Verification at Submit Time:**
  - Backend checks: Is store still open & unpaused? Is table valid & not `PAYMENT_IN_PROGRESS`? Is customer device blocked? Are all items & modifiers still active and `In Stock`?
  - If any dish just ran out of stock 1 minute ago, reject checkout cleanly with HTTP `409` and list the exact unavailable item(s) so the UI highlights them in the cart.
- **Rule 3 — Price & Name Snapshotting:**
  - Backend computes `unit_price`, `modifier_prices`, `tax_amount`, and `line_total` using **current database numbers**, and copies `item_name_snapshot` and `unit_price_snapshot` permanently onto the `order_items` row.
- **Rule 4 — Duplicate Order Protection (Slow Restaurant Wi-Fi):**
  - UI disables `Place Order` button immediately on tap (`Sending...`).
  - Client attaches a unique UUID `attempt_id` per checkout click; backend enforces a unique constraint on `attempt_id` so network retries return the existing order instead of creating duplicate kitchen tickets.

### 7.2 Checkout Split: `DINE_IN` vs. `TAKEAWAY`
- **`DINE_IN` (Option B — Open Table Tab):**
  - No immediate payment required at order submission.
  - Submits directly into the Table's `TableSession` (Round 1, Round 2, etc.).
- **`TAKEAWAY` (Pay-Upfront Rule):**
  - Customer must enter `Name *` and `Phone Number *`.
  - Customer chooses **Pay Online Now (UPI/Card)** OR **Pay Cash/Card at Counter**:
    - *Online:* Order stays `AWAITING_PAYMENT` until backend receives verified payment gateway confirmation → auto-generates Pickup Token `#T-104` and sends straight to Kitchen (`CONFIRMED / SENT_TO_KITCHEN`).
    - *Pay at Counter:* Generates Pickup Token `#T-104` in `AWAITING_COUNTER_PAYMENT` state → Kitchen does **not** cook yet → Cashier collects money at counter and taps **`Mark Paid & Send to Kitchen`**.

### 7.3 Multi-Layer Prank Prevention & Human Approval Gate
- **Layer 1 — Opaque Table URLs:** Random unguessable tokens prevent URL tampering (`?table=5`).
- **Layer 2 — Human Approval Gate (Waiter Confirms Before Kitchen):**
  - **First Order on an `EMPTY` Table:** Always enters `WAITING_CONFIRMATION` (hidden from Kitchen cooks!).
  - Staff Tablet sounds an urgent chime and pops up: `"NEW TABLE REQUEST — Table 5: 2 Burgers, 1 Coke. Guests present?"`
  - Waiter visually verifies Table 5 → taps **`Approve & Fire to Kitchen`** (opens TableSession + creates Join Code + routes to KDS) OR **`Reject (Prank / Table Empty)`**.
  - **Follow-Up Rounds on an Already-`OPEN` Table:**
    - Configurable in Settings: either **Auto-Send to Kitchen** (default for speed because the guest already passed verification + Join Code) OR **Require Waiter Confirm Every Round** (strict mode).
- **Layer 3 — Rate Limits, Unpaid Caps & Device Blocking:**
  - Rate limit: Max `2` unapproved pending orders per `device_token` at any moment.
  - Unpaid Cap: Configurable max unpaid table tab limit (e.g., `₹5,000`)—above this limit, new rounds require Manager PIN approval or partial payment.
  - **Block Device Button:** Staff can block an abusive `device_token` from a rejected/prank order so that phone cannot submit further requests for 24 hours.
- **Layer 4 — Partial Stock Rejection:**
  - If Table 5 ordered 3 dishes and 1 dish just ran out, Waiter/Kitchen can cancel **only that 1 item** (with reason `"Out of stock"`) while approving/cooking the remaining 2 dishes, pushing an instant update to Table 5's phone.

### 7.4 Kitchen Display System (KDS) & Serving Flow
- **Real-Time Order Delivery:**
  - Staff Tablet and KDS receive new tickets within `2–5 seconds` via WebSockets (with automatic 5-second HTTP polling fallback if Wi-Fi drops WebSockets).
  - Unacknowledged tickets play a repeatable audio chime.
- **KDS Ticket Layout (Designed for 3-Foot Readability):**
  - Bold Header: **`TABLE 5 (Round 2)`** or **`TAKEAWAY #T-104`** in distinct color badges (`Green` for Dine-In, `Blue` for Takeaway).
  - Live Elapsed Timer: `0–10m` (Green), `10–20m` (Amber), `20m+` (Flashing Red).
  - Large Dish Rows: `2x Paneer Tikka Burger`, indented modifiers (`+ Extra Cheese`), and **bright yellow/red highlighted Allergy/Cooking Notes** (`NO PEANUTS / MILD`).
- **Station Routing (Learned from Orgnyz):**
  - Filter tickets by Kitchen Station (`Hot Kitchen`, `Bar / Cold Drinks`, `Bakery`) so bartenders only see drinks and grill cooks only see food.
- **Unified Queue for Verbal Waiter Orders:**
  - Orders added manually by a Waiter on the Staff Tablet (for guests without phones) enter the **exact same KDS queue** and the **exact same TableSession bill**—never separate paper chits.
- **Granular Status Progression:**
  - Ticket/Item transitions: `SENT_TO_KITCHEN` → `COOKING` → `READY` → `SERVED` (or `PICKED_UP` for Takeaway).
  - Supports **item-level `Ready / Served`** so drinks go out at minute 3 while biryani cooks for 18 minutes.
  - Includes a **`Recall Completed Ticket`** tab (last 20 bumped tickets) in case a cook accidentally taps `Ready` early.

### 7.5 Mistake Cancellations (Before vs. During Cooking)
- **Stage A — Before Approval (`WAITING_CONFIRMATION`) or 30-Second Undo Timer:**
  - Customer sees a prominent **`Cancel Order`** button on their screen.
  - One tap cancels the order immediately with zero kitchen impact (and zero food waste).
- **Stage B — After Kitchen Starts Cooking (`COOKING`):**
  - Instant self-cancel button locks and switches to **`Request Cancellation`**.
  - Customer taps it and selects a quick reason (`"Ordered by mistake"`, `"Taking too long"`).
  - Staff Tablet alerts Waiter/Manager to verify with the chef:
    - If not yet started on the stove → Manager approves cancellation + removes from bill (auto-refunds if Takeaway paid online).
    - If already cooked → Manager speaks with the table or resolves manually (or marks wastage if cancelled as goodwill).
- **Stage C — After Serving (`SERVED`):**
  - Customer self-cancellation is completely disabled; only a Manager can void an item via PIN + Audit Reason.

---

## 8. Stage 4: Multi-Round Dining, Anti-Theft Audits, Billing & Payments

### 8.1 Active Table Hub (`DINE_IN`)
- Reopening the website/app during the meal lands directly on **Table 5 Active Hub**, displaying:
  - Table Name + **Group Join Code (`4829`)**.
  - Chronological list of **Round 1, Round 2, Round 3** + any **Waiter-Added Items**, each with live item status (`Cooking`, `Ready`, `Served`).
  - Live itemized subtotal, tax breakdown, and running total.
  - **`+ Order More Food`** primary action button.
  - **`View & Pay Bill`** action button.

### 8.2 Quick Guest Service Requests
- **3 Preset One-Tap Buttons:** `Call Waiter`, `Need Water / Cutlery`, `Bring Bill`.
- **Spam Guard:** `60-second` cooldown timer per table/device after each tap so children or impatient taps cannot flood the Staff Tablet.
- **Resolution Tracking:** Waiter taps `Done / Attended` on the Staff Tablet when handled.

### 8.3 Manager Adjustments & Immutable Anti-Theft Audit Log (Fixes Orgnyz Loopholes!)
- **Strict Non-Deletion Rule:**
  - Once an order enters kitchen or billing, rows are **never hard-deleted** from the database.
- **Manager PIN Required For:**
  - Voiding/removing a `COOKING` or `SERVED` item from a bill.
  - Cancelling an already-approved order.
  - Applying a manual discount (flat `₹` or `%`).
  - Re-opening or adjusting a post-bill correction (via proper Credit Note / Refund, **never** silently editing order lines while leaving the invoice unchanged!).
- **Mandatory Audit Record Fields (Every Single Time):**
  - `actor_staff_id` (Who approved it via PIN).
  - `requested_by_staff_id` (If requested by waiter).
  - `action_type` (`ORDER_CANCEL`, `POST_KOT_VOID`, `DISCOUNT_APPLIED`, `REFUND_ISSUED`).
  - `reason_code` (`Spilled`, `Quality Issue`, `Wrong Entry`, `Customer Left`, `VIP/Staff Discount`, `Other` + mandatory text note for `Other`).
  - `monetary_impact` (Exact ₹ value voided/discounted!).
  - `timestamp` (Server UTC + Restaurant Local Time).

### 8.4 Checkout Lock, Payment Methods & Split Payments
- **Mid-Payment Lock (Fixes Moving-Target Bug):**
  - Tapping **`Proceed to Pay`** locks the `TableSession` to **`PAYMENT_IN_PROGRESS`** so another friend at the table cannot submit a Round 4 order while Friend A is paying the total.
  - If the customer backs out without completing payment, session automatically unlocks back to **`OPEN`**.
- **Supported Payment Channels:**
  - **Online Payment (UPI / Card / Wallets):** Verified exclusively via server-to-server **Payment Gateway Webhooks** (never trust client-side `"success"` redirect alone!).
  - **In-Person Settlement (Cash / Physical Card Machine / Counter UPI QR):** Customer taps `Pay Waiter / Counter` → Staff Tablet alerts `"Table 5 ready to pay ₹1,450"` → Staff collects money and records payment.
- **Multi-Tender Split Payments (Fixes Orgnyz Gap):**
  - A single `TableSession` bill has a **Payments Ledger** supporting multiple payment records (e.g., `₹600 Cash` + `₹850 UPI` = `₹1,450 Total Paid`).
  - Customer UI also includes a handy read-only **"Split Equally by N People"** calculator (`₹1,450 ÷ 4 = ₹362.50 each`).

### 8.5 Legal Tax Invoice Numbering & Refunds / Credit Notes
- **Gap-Free Sequential Invoice Numbers (Fixes Orgnyz GST Loophole):**
  - **Never** assign a legal Tax Invoice Number when printing a KOT or draft estimate!
  - Assign the sequential Tax Invoice Number (`INV-2026-0001`, `INV-2026-0002`, …) **only once** at the exact moment the bill is finalized/paid—guaranteeing **zero gaps** in the tax register.
- **Refunds & Credit Notes Workflow (Fixes Orgnyz Gap):**
  - Support Full or Partial Refunds after payment (Manager PIN + mandatory reason required).
  - Every post-payment refund generates a linked **Credit Note (`CN-2026-0001`)** referencing the original `Invoice Number`, updating net revenue, tax liability, and cash/gateway settlement reports accurately.

### 8.6 Table Auto-Reset, Optional Receipts & Meal Rating
- **Instant Auto-Reset:**
  - As soon as `total_paid >= final_bill_total`, `TableSession` closes (`PAID_CLOSED`), `Join Code` expires, and Table resets to `EMPTY`.
- **Thank You Screen:**
  - Displays digital bill summary + Tax Invoice Number.
  - Optional **"Send Receipt to Phone/Email"** field (sends PDF/link; does **not** expose any unverified past order history!).
  - Optional **1–5 Star Meal Rating** + 1-line feedback box saved to Owner Dashboard.
- **Intentional v1 Exclusion Note:**
  - No "Reorder" button on past receipts/orders in v1 (customers browse today's live menu cleanly on their next visit).

---

## 9. Stage 5: Owner Tools (Inventory, Attendance & Reporting)

### 9.1 Inventory Management — Layer 1 (MVP v1)
- **Countable Ready-Made Items:**
  - Items like bottled water, soft drink cans, and packaged desserts store an integer `stock_quantity` (e.g., `24`).
  - Every confirmed/approved order deducts `quantity`; cancelled-before-cooking restores it.
  - When `stock_quantity` reaches `0`, automatically flip the item to **`Sold Out`** on all customer surfaces.
  - Manager can add restocks (`+24 units`) in 2 taps.
- **Cooked Dishes:**
  - Use instant manual **`In Stock / Out of Stock`** switches accessible by both Kitchen Staff (KDS) and Managers.

### 9.2 Inventory Management — Layer 2 (Full Raw Material & Recipe Engine, Milestone 3)
- **Fixes Every Orgnyz Inventory Loophole:**
  - **1. Automatic Unit Conversion System:**
    - Store inventory internally in **base units** (`grams`, `milliliters`, `pieces`).
    - Allow buying and displaying in **purchase/recipe units** (`1 kg = 1,000 g`, `1 L = 1,000 ml`, `1 dozen = 12 pcs`).
    - Example: Owner enters Purchase `"10 kg Cheese"`; Chef enters Recipe `"120 g Cheese"`—system handles all math automatically with zero awkward `0.12` decimals.
  - **2. Raw Material Opening Stock Valuation:**
    - Creating a raw material with initial `Current Stock > 0` requires an optional/default `Opening Unit Cost` so Inventory Valuation is never artificially `₹0`.
  - **3. Unified Purchase + Batch + Supplier Payment Flow:**
    - `Add Purchase` supports `Supplier *`, `Supplier Invoice No.`, `Purchase Date *`, multiple `Raw Material` rows (`Qty`, `Unit`, `Unit Price`, optional **`Batch Number`** & **`Expiry Date`** auto-creating FIFO expiry batches!), `Tax %`, `Discount`, and `Payment Status / Paid Amount / Payment Method` (`Paid`, `Partial`, `Credit`).
    - Eliminates the Orgnyz disconnect where Purchases and Expiry Batches had to be entered twice in separate screens.
  - **4. Full Recipe Deduction (Main Dish + Add-Ons + Sub-Recipes):**
    - Map ingredients per **Menu Item Size** (`Pizza Large = 250g Dough + 150g Cheese`).
    - Map ingredients on **Modifier Options** (`+ Extra Cheese = +50g Cheese`).
    - Support **Prep Sub-Recipes** (e.g., `1 Batch Pizza Sauce (5L)` consumes tomatoes, garlic, oil → dishes consume `80 ml Pizza Sauce`).
  - **5. Immutable Stock Movement Ledger + Mandatory Notes:**
    - Every change writes an append-only row to `stock_movements` (`PURCHASE`, `ORDER_DEDUCT`, `CANCEL_RESTORE`, `WASTAGE`, `SPOILAGE`, `EXPIRED`, `STAFF_MEAL`, `THEFT`, `PHYSICAL_AUDIT`).
    - `Current Stock` in Adjustment modals is strictly **read-only** (not an editable spinbutton!).
    - Deductions for `Expired` or `Damaged` link directly to the specific **Expiry Batch** and include a mandatory `Notes` box for `Theft` or `Other`.
  - **6. Smart Order Cancellation Stock Rule:**
    - Order cancelled *before* `COOKING` → automatically writes `CANCEL_RESTORE` (+ingredients back to usable stock).
    - Order cancelled *after* `COOKING` → automatically writes `WASTAGE` (ingredients stay deducted and show up in Wastage Cost reports).
  - **7. Low-Stock Alerts & Auto-86:**
    - Configurable `minimum_threshold` per raw material (e.g., `Cheese < 1,000 g` triggers morning Owner alert; `0 g` optionally auto-marks dependent recipes `Sold Out`).
  - **8. True Dish Cost (`COGS`) & Profit Margin:**
    - Calculates exact ingredient cost per dish from weighted-average or FIFO batch purchase prices (`Selling Price ₹300 - Ingredient Cost ₹85 = ₹215 Gross Profit (71.6%)`).

### 9.3 Staff Attendance & Shift Management (For Out-of-Town Owner)
- **Sub-Problem:** Owner needs to verify who came to work, who was late, and who was absent—without letting staff fake check-ins from home.
- **Plain-English Solution:**
  - **Weekly Roster:** Owner assigns each staff member's work days & shift times (`10:00 AM – 7:00 PM`, `Mon: Weekly Off`) or pre-marks `Approved Leave`.
  - **Counter-Tablet-Only Clock-In / Clock-Out:**
    - Attendance endpoints **reject** logins from personal phones/home networks; staff must clock in on the **registered Counter Tablet** physically inside the restaurant.
    - Staff tap their name → enter their **4-digit PIN** → optional 1-second front-camera snapshot (prevents buddy-punching).
  - **Automatic Attendance States:**
    - Within grace window (e.g., `<= 15 mins` after shift start) → **`Present`**.
    - After grace window (`> 15 mins` late) → **`Late`** (logs exact minutes late).
    - No clock-in `30 mins` past shift start (and not on leave) → **`Absent`** + optional push/email alert to Owner's phone.
    - Forgot to tap Clock-Out at closing → flagged **`Missed Clock-Out`** for Manager correction next morning (never counts 24-hour phantom shifts!).
  - **Remote Owner Attendance View:**
    - Pick any calendar date → instant summary (`Scheduled: 8 | Present: 6 | Late: 1 | Absent: 1`) with clock-in timestamps, photos, and total hours worked.

### 9.4 Owner Reporting, Cash Drawer & Audit Suite
- **Fix Every Orgnyz Reporting & Filtering Flaw:**
  - **1. Cash Drawer & Shift Reconciliation (Real Daily Closing):**
    - Track `Opening Float` at shift start (`₹2,000` in drawer).
    - Add `Cash Sales Collected` − `Cash Refunds` + `Pay-Ins / Petty Cash Pay-Outs` (e.g., `-₹300 bought ice`) = **`Expected Cash in Drawer`**.
    - Cashier enters `Actual Counted Cash` at closing → system highlights exact `Over / Short Variance` (`-₹50 short`) and marks the day **`Confirmed Closed`**.
  - **2. Sales Summary & Advanced Analytics:**
    - Period filters (`Today`, `Yesterday`, `This Week`, `This Month`, `Custom`) with honest `(i)` definition tooltips (keeping Orgnyz's best feature!).
    - Breakdown by `Order Type` (`Dine-In` vs. `Takeaway`), `Payment Method` (`Cash`, `UPI`, `Card`, `Split`), `Hourly Heatmap`, and `Top/Bottom Items` (including Recipe COGS & Margin in Milestone 3).
  - **3. Exception & Anomaly Detector (`Items to Review`):**
    - Automatically flags any served order missing a bill, unpaid closed tables, tax mismatches, or abnormal cash variances.
  - **4. Discounts, Voids, Cancellations & Refunds Audit Report:**
    - Lists every single cancelled order, post-KOT voided dish, manual discount, and post-bill refund/credit note with: **Staff Name, Manager Approver, Reason, Monetary Impact, and Timestamp**.
  - **5. Tax & Gap-Free Invoice Register:**
    - Separates `Sales Before Tax`, `CGST/SGST` (or custom tax components), `Credit Notes / Refunds`, and sequential `Invoice Numbers` with zero cancelled-KOT gaps.
  - **6. Operational Order History Search (`/history`):**
    - Filterable by Date Range, Order Type, Status, **Payment Method**, **Staff/Cashier**, **Discounted/Voided Only**, and searchable by **Invoice #, Order #, Customer Name, or Phone**—with responsive scroll inside filter popovers and `Download Excel / CSV / PDF`.
  - **7. Clean Data Rules:**
    - **Never** hardcode demo/mock items inside production report filter dropdowns (show real database records or clean empty states).
    - **Never** expose internal developer telemetry (`LLM Prompt Tokens`, `$0.0000` API costs) to restaurant owners.

---

## 10. Stage 6: Future Expansion (Order From Home & Delivery — Milestone 4)

### 10.1 What Changes When Customers Order From Home
- **Verified Identity:** Require fast **Phone OTP Login** before placing any home order (no anonymous unverified home orders).
- **Saved Addresses:** Customers store `Home` / `Office` addresses with Flat/House No., Street, Landmark, and GPS Map Pin.
- **Delivery Geofence & Dynamic Fees:**
  - Store restaurant GPS coordinates + `Max Delivery Radius` (e.g., `5 km`) or polygon zone.
  - Calculate distance at address selection:
    - Within range → allow `DELIVERY` and calculate distance fee (e.g., `₹20` under 2 km, `₹40` up to 5 km, Free above `₹500`).
    - Out of range → disable `DELIVERY` clearly and suggest `Self-Pickup`.
- **Home-Order Prank & COD Fraud Prevention:**
  - Require Phone OTP verification.
  - Enforce configurable **COD Max Order Cap** (e.g., max `₹1,000` COD; higher orders require Online Payment).
  - Maintain a phone-number **Refusal / Abuse Blocklist** for customers who repeatedly reject COD deliveries at the door.
- **Packaging & Kitchen Differentiation:**
  - KDS flashes **`HOME DELIVERY`** in a distinct purple/blue badge so cooks pack in sealed containers instead of dining plates.
  - Apply optional `Packaging Fee` for `DELIVERY` / `TAKEAWAY` orders (`₹0` for `DINE_IN`).
  - Filter menu items using the `available_for_delivery` boolean built in Stage 1 (hides delicate dine-in-only items).
- **Driver Dispatch & Rider Mobile App:**
  - Phase 6A (Simple): Assign driver name/phone on Staff Tablet → mark `Out for Delivery` → mark `Delivered`.
  - Phase 6B (Full Rider App): Riders accept assigned batches, view map navigation, broadcast live background GPS, collect **4-digit Delivery OTP** from customer at doorstep, and settle collected COD cash with counter cashier.

### 10.2 Architectural Hooks Built Right Now in v1 (Zero Rewrite Guarantee)
- Every order uses an **`order_type`** enum (`DINE_IN`, `TAKEAWAY`, and later `DELIVERY`).
- `table_id` and `table_session_id` on `orders` are **nullable** (required for `DINE_IN`, null for `TAKEAWAY` and future `DELIVERY`).
- `delivery_address_id`, `delivery_fee`, `packaging_fee`, and `rider_id` columns are cleanly extensible on `orders` without altering dine-in core logic.
- All pricing, tax, stock, and order state-machine rules live exclusively in the **Central Backend API**, so adding home delivery UI screens later reuses 100% of menu, cart, payment, and KDS engines.

---

## 11. Non-Functional Requirements & Engineering Rules

### 11.1 Financial & Data Integrity Rules
- **No Floating-Point Money Math:**
  - Store **all** monetary amounts (`unit_price`, `tax`, `discount`, `total`, `cash_float`) as **integers in minor currency units** (e.g., paise/cents: `₹149.50` = `14950`).
  - Convert to decimal strings (`"149.50"`) only at the UI display layer.
- **Strict Order & Session State Machines:**
  - Enforce valid state transitions exclusively on the backend:
    - Order Ticket: `AWAITING_PAYMENT` (Takeaway online) / `AWAITING_COUNTER_PAYMENT` / `WAITING_CONFIRMATION` → `SENT_TO_KITCHEN` → `COOKING` → `READY` → `SERVED` / `PICKED_UP` (or `REJECTED` / `CANCELLED`).
    - Table Session: `PENDING_OPEN` → `OPEN` → `PAYMENT_IN_PROGRESS` → `PAID_CLOSED` (or `REJECTED_CLOSED`).
  - Reject any invalid backward or skipped status jumps via API error `400/409`.
- **Immutable Financial Snapshots:**
  - Once an invoice is generated or an order is placed, menu item renames, deletions, or price edits **never** mutate historical order items or invoices.

### 11.2 Real-Time Sync & Poor Wi-Fi Resilience
- **Live Updates:**
  - Use **WebSockets / Server-Sent Events (SSE)** for instant updates (`< 2 seconds`) across KDS, Staff Tablet, and Customer Active Table Hub.
  - Implement automatic **5–10 second HTTP Polling fallback** if WebSockets disconnect on unstable restaurant Wi-Fi.
- **Idempotency & Concurrency:**
  - Checkout API requires client-generated `attempt_id` (`Idempotency-Key`) to block duplicate orders from slow connections or double taps.
  - Database row-level locking/transactions wrap payment recording, stock deductions, and invoice number sequencing (`INV-YYYY-XXXX`) so two simultaneous cashiers never generate the same invoice number or oversell the last soda can.

### 11.3 Security & Access Control
- **Server-Enforced RBAC:**
  - Every API route verifies user/staff role AND scope on the server (never rely on hiding frontend sidebar links alone).
- **PIN & Password Hygiene:**
  - Hash passwords with `bcrypt`/`argon2` and hash 4-digit Staff PINs per restaurant; rate-limit failed PIN attempts (e.g., 5 wrong tries = 5-minute lock) to prevent brute-forcing `0000–9999`.
- **Webhook Verification:**
  - Online payment confirmations must verify cryptographic **Payment Gateway Webhook Signatures** (Stripe/Razorpay) before marking any order or table session `PAID`.

### 11.4 Media, Performance & UI Quality Standards
- **External Object Storage:**
  - Upload dish photos, logos, and attendance check-in snapshots to Cloud Object Storage (e.g., Cloudinary / S3 / R2) and store **only URLs** in the SQL database; compress/resize dish thumbnails automatically (`< 200 KB`) so QR menus load in `< 2 seconds` on 4G.
- **UI/UX Quality Bar (Direct Fixes from Orgnyz Audit):**
  - **Responsive Sidebars & Popovers:** Never clip bottom sidebar items at `1280×720` or push filter action buttons (`Apply`/`Reset`) off-screen; always use internal scroll containers.
  - **Mobile Filter Bars:** Wrap or cleanly scroll filter pills on `390px` mobile screens without awkward horizontal clipping.
  - **Clean Empty States:** Never instruct users to click buttons that don't exist (`"+ Add New"` vs `"+ Takeaway"`); disable export buttons when 0 rows exist (or clearly explain why).
  - **Strict Copy Accuracy:** Spell labels consistently (`Non-Veg`, `Trial`, `Affiliate`); never promise `"Offline Support"` unless genuinely implemented.

---

## 12. Competitive Lessons Learned (Orgnyz Audit)

| Area | What Orgnyz Does | Loophole / Bug Found in Orgnyz | How Our Platform Solves It |
| :--- | :--- | :--- | :--- |
| **Customer QR Ordering** | Single restaurant-wide URL showing read-only menu. | No table QR codes, no cart, no ordering, no self-payment. | Per-table opaque QR links + Guest self-ordering + Multi-round Table Hub + Online/Table pay. |
| **Prank Prevention** | N/A (staff-only POS). | Any future self-ordering without checks invites fake table orders. | Auto-open on first order + **Human Approval Gate** before KDS + **4-digit Friend Join Code** + rate limits. |
| **Voids & Discounts** | Records %/amount on bill; post-KOT shows qty only. | No `who`, no `why`, no voided ₹ value, zero pre-KOT removal log. | Mandatory Manager PIN + mandatory `Reason` + immutable `Audit Log` capturing exact ₹ impact. |
| **Tax Invoice Numbering** | Assigns invoice number on first KOT/bill print. | Cancelled orders leave illegal gaps in sequential tax invoices. | Assign sequential Tax Invoice # **only once at final billing/payment**. |
| **Post-Bill Corrections** | Allows editing order lines after completion. | Tooltip admits: *"changes order lines, not finalized bill"* → accounting desync! | Lock finalized invoices; handle post-bill changes strictly via linked **Refunds & Credit Notes**. |
| **Split Payments & Refunds** | Not supported (`"not tracked"` in reports). | Cannot record half Cash + half UPI or partial refunds. | Full **Payments Ledger** (multi-tender split payments) + linked **Credit Notes**. |
| **Cash Drawer Closing** | Totals recorded payment types only. | No opening float, physical cash count, or petty cash (`"not confirmed closing"`). | Dedicated **Shift Cash Drawer** module (`Opening Float + Cash Sales - Payouts vs Actual Count`). |
| **Inventory & Units** | Raw materials, FIFO batches, size-level recipes. | No `kg↔g` conversion; Purchases disconnected from Batches; Add-ons not deducted; mock filter items shown. | Built-in **base-unit conversion**, unified Purchase+Batch flow, Add-on/Sub-recipe deduction, zero hardcoded demo filters. |
| **Taxes & Hours** | Flat single `%` tax; closing hours stop at `11:59 PM`. | Cannot split CGST/SGST, toggle tax-inclusive, or run 2 AM bars / split shifts. | Multi-component & category tax slabs + inclusive/exclusive toggle + post-midnight & split-shift hours. |
| **Staff & Attendance** | Email-required accounts; 4 rigid roles. | No PIN switching on shared tablets; no attendance for out-of-town owner. | **4-digit Terminal PIN** quick switching + **Tablet-Only Clock-In/Out** with late/absent tracking. |
| **UI Polish & Onboarding** | Fast POS search, good `(i)` report tooltips. | Eager red errors on load, settings reset bug (`KOT` reverted false), clipped sidebar, `"No-Veg"`/`"Trail"` typos. | Blur/submit validation, atomic settings persistence, responsive scrollable layouts, clean QA checklist. |

---

## 13. Launch Readiness Checklist & Success Metrics (KPIs)

### 13.1 MVP Launch Readiness Checklist (Before Putting QR Stickers on Real Tables)
- **Stage 1 Verified:**
  - Owner can complete restaurant setup, taxes, post-midnight hours, tables, QR PDF export, and menu/modifier groups with zero premature red errors.
  - All settings persist reliably across browser refreshes and server restarts.
- **Stage 2 Verified:**
  - Scanning any table QR on iOS Safari and Android Chrome loads the menu in `< 3 seconds` with zero forced signup.
  - Table auto-open, 4-digit Friend Join Code, Move Table, Merge Table, and View-Only Closed Mode all pass manual testing.
- **Stage 3 Verified:**
  - Double-tapping `Place Order` on throttled 3G creates exactly **1** order.
  - Server rejects tampered prices and out-of-stock cart items cleanly.
  - First order on an empty table **never** reaches Kitchen KDS until Waiter taps `Approve`.
  - KDS plays audio chime, highlights allergy notes, updates SLA timer colors, and supports item-level `Ready / Served`.
- **Stage 4 Verified:**
  - Multi-round dining adds smoothly to one Table Session; `Proceed to Pay` locks new rounds cleanly.
  - Split payment (`Cash + UPI`) closes the session, generates a gap-free Tax Invoice #, and resets the table to `EMPTY` automatically.
  - Manager PIN + Reason audit log records every void, discount, post-cooking cancellation, and refund.
- **Stage 5 Verified:**
  - Countable inventory auto-flips to `Sold Out` at `0`.
  - Staff Clock-In succeeds on registered Counter Tablet and fails/blocks from external personal devices.
  - Owner Daily Closing & Audit Reports match test payments to the exact rupee/paisa.

### 13.2 Measurable Success Metrics (KPIs)
- **Customer Adoption & Speed:**
  - `% of Dine-In tables placing at least 1 self-order via QR` (Target: `>= 60%` within 30 days).
  - `Time from QR scan to Round 1 order submitted` (Target: `< 3 minutes`).
  - `Average order mistakes / wrong-dish complaints` (Target: `< 1%` thanks to visual selection & KDS notes).
- **Kitchen & Staff Efficiency:**
  - `Waiter time to approve/reject incoming first-time table orders` (Target: `< 30 seconds`).
  - `Average kitchen prep SLA compliance` (`Orders Ready within target prep time >= 85%`).
  - `Zero prank orders reaching kitchen cooks` (`0%` false-ticket kitchen waste).
- **Owner Financial Accuracy & Control:**
  - `Daily Cash Drawer variance` (Target: `0` unexplained variance).
  - `100% of voids, discounts, and refunds linked to a Staff ID + Reason`.
  - `System Uptime during operating hours` (Target: `>= 99.5%`).

---

## 14. Step-by-Step User Journeys & Real-Life Edge-Case Playbook

### 14.1 Journey A — Family of Four Dining In (Happy Path + Multi-Round)
- **Step 1 — Arrival & Scan:**
  - Family sits down at Table 5 (`EMPTY` in the staff system).
  - Father points his phone camera at the Table 5 QR sticker (`yourapp.com/t/k9p2m7x4`).
  - Mobile browser opens the menu in under 3 seconds showing `"Ordering for: Table 5 (Main Hall)"`—no app install or signup required.
- **Step 2 — Round 1 (Drinks & Starters):**
  - Father taps `Cold Beverages` → adds `2x Fresh Lime Soda` (`Sweet & Salted`).
  - Daughter taps `Starters` → selects `Paneer Tikka`, adds note `"Mild spice"`, adds to cart.
  - Cart saves locally on father's phone automatically; he taps `Place Order`.
- **Step 3 — Anti-Prank Human Approval:**
  - Order enters `WAITING_CONFIRMATION` (Kitchen cooks do **not** see it yet).
  - Waiter's Counter Tablet chimes `"New Request — Table 5: 2 Lime Soda, 1 Paneer Tikka"`.
  - Waiter glances at Table 5, sees the family seated, and taps **`Approve & Open Table 5`**.
  - System flips Table 5 to `OPEN`, generates **Join Code `4829`** on father's phone, and routes `2x Lime Soda` to `Bar` KDS and `1x Paneer Tikka` to `Hot Kitchen` KDS.
- **Step 4 — Friend / Spouse Joins on Their Own Phone:**
  - Mother scans the same Table 5 QR sticker 5 minutes later.
  - Screen detects Table 5 is already `OPEN` and asks for the 4-digit Join Code.
  - Father reads `4829` off his screen; mother enters `4829` + her first name `"Meera"` and now sees the live shared Table 5 Hub.
- **Step 5 — Kitchen Prepares & Serves:**
  - Bar finishes `2x Lime Soda` in 3 minutes and taps `Ready` → Waiter serves drinks and marks `Lime Soda: Served` while `Paneer Tikka` continues cooking.
  - Kitchen finishes `Paneer Tikka` at minute 12 and taps `Ready` → Waiter serves it.
- **Step 6 — Round 2 (Main Course + Waiter-Added Item):**
  - At minute 25, mother taps **`+ Order More Food`** on her phone and orders `2x Butter Naan` + `1x Dal Makhani`.
  - Because Table 5 is already verified `OPEN` (and auto-approve follow-ups is ON), Round 2 fires straight to Kitchen KDS.
  - Grandmother at the table doesn't use a phone and asks the passing waiter for `1x Masala Chai` → Waiter adds `1x Masala Chai` to Table 5 from the Staff Tablet; it appears immediately on Kitchen KDS and on the family's live phone bill.
- **Step 7 — Quick Service Request:**
  - Father taps **`Need Water / Cutlery`** on Table 5 Hub → Staff Tablet shows `"Table 5 needs water"`; waiter brings a jug and taps `Done`.
- **Step 8 — Final Payment & Auto-Reset:**
  - Family finishes eating and taps **`View & Pay Bill`** (`Total: ₹1,450` including tax).
  - Table 5 locks temporarily (`PAYMENT_IN_PROGRESS`) so no extra items get added mid-payment.
  - Father chooses **`Pay Cash / Card at Table`** → brings ₹500 cash + pays ₹950 via counter UPI QR.
  - Cashier records Split Payment (`₹500 Cash + ₹950 UPI = ₹1,450`) → System assigns Tax Invoice **`INV-2026-0042`**, closes Table 5 Session (`PAID_CLOSED`), expires Join Code `4829`, and resets Table 5 to **`EMPTY`**.
  - Father's phone shows `"Paid! Thank You"` with Tax Invoice `INV-2026-0042`, an optional field to receive his receipt via WhatsApp/Email, and a quick 5-star rating.

### 14.2 Journey B — Walk-In Takeaway Customer
- **Step 1:** Customer walks up to the counter or opens the Customer App and selects **`Takeaway / Self-Pickup`**.
- **Step 2:** Browses available menu, adds `1x Veg Biryani (Regular)` and `1x Coke Can` (stock count `24`).
- **Step 3:** Checkout asks for `Name *` (`"Arjun"`) and `Phone *` (`"9876543210"`).
- **Step 4:** Customer taps **`Pay Online (UPI)`** and completes payment.
- **Step 5:** Payment gateway webhook confirms payment → Backend deducts `1` from `Coke Can` (`24 → 23`), assigns Tax Invoice `INV-2026-0043` and Pickup Token **`#T-104`**, and sends ticket straight to Kitchen KDS with blue **`TAKEAWAY`** badge.
- **Step 6:** Cook taps `Ready`; packed bag waits on pickup shelf; Arjun's phone notifies `"Order #T-104 Ready for Pickup!"`.
- **Step 7:** Arjun shows `#T-104` at counter; staff hand over sealed bag and tap **`Handed Over / Completed`**.

### 14.3 Journey C — Handling All Messy Edge Cases in Plain English
- **Edge Case 1 — Prank Scan from Home:**
  - Ex-visitor scans yesterday's photo of Table 5's QR from their bedroom when Table 5 is empty and submits 10 pizzas.
  - Order stays in `WAITING_CONFIRMATION`; Waiter sees Table 5 is physically empty, taps **`Reject (Table Empty)`**, and optionally taps **`Block Device (24h)`**. Kitchen never sees a single pizza.
- **Edge Case 2 — Guests Move Tables Mid-Meal:**
  - Guests at Table 5 ask to move to Table 9 away from the AC draft.
  - Waiter opens Table 5 on Staff Tablet → taps **`Move Table → Table 9`**.
  - Open session, Round 1/2 tickets, Join Code, and running ₹680 bill transfer cleanly to Table 9; Table 5 resets to `EMPTY`.
- **Edge Case 3 — Large Group Pushes Two Tables Together:**
  - 8 friends push Table 4 and Table 5 together.
  - Waiter taps **`Merge Tables (Table 4 + Table 5)`** → both QR stickers now resolve to the exact same `TableSession`.
- **Edge Case 4 — Dish Runs Out After Order Approval:**
  - Table 5 ordered `Gulab Jamun` + `Dal Makhani`. Chef shouts `Gulab Jamun` finished.
  - Kitchen/Manager cancels **only** `Gulab Jamun` (`Reason: Out of stock`) and flips `Gulab Jamun` to `Sold Out`.
  - `Dal Makhani` keeps cooking; Table 5's phone updates bill automatically and shows `"Gulab Jamun was unavailable and removed from your bill"`.
- **Edge Case 5 — Customer Mistake Cancellation:**
  - Customer accidentally taps `Place Order` with `3x Pasta` instead of `1x`.
  - Within the 30-second Undo window (or before Waiter approves), they tap **`Cancel Order`** → cancels immediately with zero kitchen waste.
  - If Kitchen already tapped `Cooking`, customer taps **`Request Cancellation`** → Manager checks pan with chef, then either approves cancel + records reason, or declines if already cooked.
- **Edge Case 6 — Waiter Forgot to Close Paid Table? (Impossible Now):**
  - Because recording full payment automatically closes the Table Session and resets Table 5 to `EMPTY`, a waiter can never forget to close a paid table.
  - If guests walked out *without* paying (dine-and-dash or idle unpaid table), the 90-minute yellow alert flags the table for Manager review (`Void / Write-Off` with audit log).
- **Edge Case 7 — Out-of-Town Owner Checks Morning Operations:**
  - Owner is traveling in another city at `10:30 AM`.
  - Opens Admin Portal on laptop → opens **Attendance** → sees `6/7 Present on time`, `1 Absent (Rohan — Kitchen, Shift started 10:00 AM)` with check-in photos of everyone who clocked in on the restaurant's Counter Tablet.
  - Checks **Low Stock Alerts** → sees `Mozzarella Cheese: 800g remaining (Below 1,000g minimum)` and calls supplier.
  - At `11:30 PM`, checks **Daily Closing Report** → confirms `₹18,400 Cash + ₹34,200 UPI/Card`, `₹0 Cash Drawer Variance`, and reviews the 1 `Post-KOT Void` (`₹220 Soup — Spilled by Waiter Amit, Approved by Manager Priya`).

---

## 15. Operational Acceptance Criteria (QA Test Scenarios)

### 15.1 Onboarding, Settings & Menu QA
- **TC-01 (No Premature Errors):** Opening Onboarding Step 1 must display **0 red error messages** until the user blurs an invalid field or submits the form.
- **TC-02 (Past-Midnight Hours):** Setting Friday hours `11:00 AM` to `02:00 AM (Next Day)` must save cleanly and allow customer ordering at `01:15 AM` Saturday morning.
- **TC-03 (Settings Persistence):** Enabling `KDS Screen` and `Auto-Approve Follow-up Rounds` in Settings must remain enabled after logging out and logging back in.
- **TC-04 (Modifier Validation):** Tapping a dish with a `Required (Min 1)` Size group must keep `Add to Cart` disabled until a size is selected.

### 15.2 Ordering, Security & KDS QA
- **TC-05 (Price Tampering Block):** Intercepting a checkout API call and changing a `₹250` burger payload price to `₹1` (or adding an unlisted price field) must still bill the customer **`₹250`** from the database.
- **TC-06 (Slow Wi-Fi Idempotency):** Submitting the same `attempt_id` 3 times concurrently must create **exactly 1** order ticket in the database and KDS.
- **TC-07 (Anti-Prank Gate):** Submitting Round 1 on an `EMPTY` table must **not** appear on the Kitchen KDS screen until a Waiter/Manager explicitly taps `Approve`.
- **TC-08 (KDS Recall):** Marking a ticket `Ready` by mistake and clicking `Recall` within the Completed drawer must restore it to the Active KDS board with its original elapsed timer intact.

### 15.3 Billing, Audit & Inventory QA
- **TC-09 (Payment Lock):** While Table 5 is in `PAYMENT_IN_PROGRESS`, attempting to submit a new Round from a second phone at Table 5 must fail gracefully with `"Payment is currently in progress for this table"`.
- **TC-10 (Gap-Free Invoices):** Creating 5 orders where Order #2 is rejected as a prank and Order #4 is cancelled before billing must produce consecutive Tax Invoice numbers **`INV-001`, `INV-002`, `INV-003`** with **zero gaps**.
- **TC-11 (Mandatory Audit Trail):** Attempting to void a `SERVED` item or apply a manual discount without both a **Manager PIN** and a **Reason** must be rejected by the backend API.
- **TC-12 (Unit Conversion Math):** Purchasing `2 kg` of Paneer (`2,000 g`) and selling `3` dishes that each consume `150 g` (`450 g` total) must accurately leave `1,550 g` (`1.55 kg`) in stock.
- **TC-13 (Attendance Device Lock):** Attempting to hit the `Clock In` API from a non-registered device/browser must be rejected; only the registered in-store Counter Tablet can record clock-ins.
