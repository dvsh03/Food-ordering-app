-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'MANAGER', 'WAITER_CASHIER', 'KITCHEN', 'RIDER', 'REGIONAL_MANAGER', 'HQ_SPECIALIST');

-- CreateEnum
CREATE TYPE "DeviceType" AS ENUM ('COUNTER_TABLET', 'KDS_SCREEN');

-- CreateEnum
CREATE TYPE "DietaryType" AS ENUM ('VEG', 'NON_VEG', 'EGG', 'VEGAN', 'JAIN');

-- CreateEnum
CREATE TYPE "StockMode" AS ENUM ('MANUAL_TOGGLE', 'COUNTABLE');

-- CreateEnum
CREATE TYPE "ModifierGroupType" AS ENUM ('VARIANT_SIZE', 'ADD_ON');

-- CreateEnum
CREATE TYPE "TableSessionStatus" AS ENUM ('PENDING_OPEN', 'OPEN', 'PAYMENT_IN_PROGRESS', 'PAID_CLOSED', 'REJECTED_CLOSED', 'WRITE_OFF_CLOSED');

-- CreateEnum
CREATE TYPE "OrderType" AS ENUM ('DINE_IN', 'TAKEAWAY', 'DELIVERY');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('AWAITING_PAYMENT', 'AWAITING_COUNTER_PAYMENT', 'WAITING_CONFIRMATION', 'SENT_TO_KITCHEN', 'COOKING', 'READY', 'SERVED_OR_PICKED_UP', 'CANCELLED', 'REJECTED');

-- CreateEnum
CREATE TYPE "OrderItemKitchenStatus" AS ENUM ('QUEUED', 'COOKING', 'READY', 'SERVED', 'VOIDED');

-- CreateEnum
CREATE TYPE "CancelRequestStatus" AS ENUM ('NONE', 'PENDING', 'APPROVED', 'DECLINED');

-- CreateEnum
CREATE TYPE "ServiceRequestType" AS ENUM ('CALL_WAITER', 'WATER_CUTLERY', 'BRING_BILL');

-- CreateEnum
CREATE TYPE "ServiceRequestStatus" AS ENUM ('PENDING', 'ATTENDED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'UPI_ONLINE', 'CARD_ONLINE', 'CARD_POS_MACHINE', 'UPI_COUNTER_QR');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'CAPTURED', 'FAILED');

-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('NONE', 'FLAT', 'PERCENT');

-- CreateEnum
CREATE TYPE "RefundMethod" AS ENUM ('CASH', 'GATEWAY_REVERSAL');

-- CreateEnum
CREATE TYPE "InvoiceDocType" AS ENUM ('INVOICE', 'CREDIT_NOTE');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'LATE', 'ABSENT', 'ON_LEAVE', 'MISSED_CLOCK_OUT');

-- CreateEnum
CREATE TYPE "CashDrawerShiftStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "CashDrawerMovementType" AS ENUM ('PAY_IN', 'PETTY_CASH_PAY_OUT');

-- CreateEnum
CREATE TYPE "AuditActorType" AS ENUM ('STAFF', 'GUEST', 'SYSTEM');

-- CreateEnum
CREATE TYPE "AuditEntityType" AS ENUM ('ORDER', 'ORDER_ITEM', 'TABLE_SESSION', 'INVOICE', 'STAFF', 'MENU_ITEM');

-- CreateEnum
CREATE TYPE "AuditActionType" AS ENUM ('ORDER_CANCEL', 'POST_KOT_VOID', 'DISCOUNT_APPLIED', 'REFUND_ISSUED', 'TABLE_WRITE_OFF', 'PIN_OVERRIDE');

-- CreateEnum
CREATE TYPE "AuditReasonCode" AS ENUM ('SPILLED', 'QUALITY_ISSUE', 'WRONG_ENTRY', 'CUSTOMER_LEFT', 'VIP_STAFF_DISCOUNT', 'OUT_OF_STOCK', 'OTHER');

-- CreateTable
CREATE TABLE "restaurants" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "restaurant_type" TEXT NOT NULL DEFAULT 'Casual Dining',
    "country_code" TEXT NOT NULL DEFAULT 'IN',
    "state" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "postal_code" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "logo_url" TEXT,
    "brand_color_hex" TEXT NOT NULL DEFAULT '#EA580C',
    "currency_code" TEXT NOT NULL DEFAULT 'INR',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "fy_start_day" INTEGER NOT NULL DEFAULT 1,
    "fy_start_month" INTEGER NOT NULL DEFAULT 4,
    "tax_inclusive_pricing" BOOLEAN NOT NULL DEFAULT false,
    "gst_number" TEXT,
    "fssai_number" TEXT,
    "extra_registrations_json" JSONB,
    "is_paused" BOOLEAN NOT NULL DEFAULT false,
    "pause_message" TEXT,
    "pause_until" TIMESTAMPTZ(6),
    "auto_approve_followup_rounds" BOOLEAN NOT NULL DEFAULT true,
    "max_unpaid_tab_minor" INTEGER NOT NULL DEFAULT 500000,
    "onboarding_completed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "restaurants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operating_hours" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "day_of_week" INTEGER NOT NULL,
    "open_time_minutes" INTEGER NOT NULL,
    "close_time_minutes" INTEGER NOT NULL,
    "is_closed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "operating_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_slabs" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "total_rate_bps" INTEGER NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "tax_slabs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_components" (
    "id" TEXT NOT NULL,
    "tax_slab_id" TEXT NOT NULL,
    "component_name" TEXT NOT NULL,
    "rate_bps" INTEGER NOT NULL,

    CONSTRAINT "tax_components_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registered_devices" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "device_name" TEXT NOT NULL,
    "device_type" "DeviceType" NOT NULL,
    "device_secret_hash" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_seen_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registered_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_users" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "email" TEXT,
    "password_hash" TEXT,
    "password_reset_token_hash" TEXT,
    "password_reset_expires_at" TIMESTAMPTZ(6),
    "pin_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "assigned_station_ids" JSONB,
    "assigned_floor_ids" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "staff_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_shifts" (
    "id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "day_of_week" INTEGER NOT NULL,
    "shift_start_minutes" INTEGER NOT NULL,
    "shift_end_minutes" INTEGER NOT NULL,
    "is_day_off" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "staff_shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_logs" (
    "id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "registered_device_id" TEXT NOT NULL,
    "business_date" DATE NOT NULL,
    "clock_in_at" TIMESTAMPTZ(6) NOT NULL,
    "clock_out_at" TIMESTAMPTZ(6),
    "checkin_photo_url" TEXT,
    "status" "AttendanceStatus" NOT NULL,
    "minutes_late" INTEGER NOT NULL DEFAULT 0,
    "edited_by_manager_id" TEXT,
    "edit_note" TEXT,

    CONSTRAINT "attendance_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_groups" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "menu_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_categories" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "tax_slab_id" TEXT,
    "name" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "menu_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_items" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "item_code" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "image_url" TEXT,
    "base_price_minor" INTEGER NOT NULL,
    "dietary_type" "DietaryType" NOT NULL DEFAULT 'VEG',
    "allergen_tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "prep_time_minutes" INTEGER NOT NULL DEFAULT 15,
    "is_bestseller" BOOLEAN NOT NULL DEFAULT false,
    "stock_mode" "StockMode" NOT NULL DEFAULT 'MANUAL_TOGGLE',
    "stock_count" INTEGER,
    "is_in_stock" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "available_for_delivery" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "menu_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "modifier_groups" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "group_type" "ModifierGroupType" NOT NULL,
    "min_select" INTEGER NOT NULL DEFAULT 0,
    "max_select" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "modifier_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "modifier_options" (
    "id" TEXT NOT NULL,
    "modifier_group_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price_delta_minor" INTEGER NOT NULL DEFAULT 0,
    "is_in_stock" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "modifier_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_item_modifier_groups" (
    "menu_item_id" TEXT NOT NULL,
    "modifier_group_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "menu_item_modifier_groups_pkey" PRIMARY KEY ("menu_item_id","modifier_group_id")
);

-- CreateTable
CREATE TABLE "floor_zones" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "floor_zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tables" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "floor_zone_id" TEXT NOT NULL,
    "table_name" TEXT NOT NULL,
    "seat_capacity" INTEGER NOT NULL DEFAULT 4,
    "qr_token" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "table_sessions" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "primary_table_id" TEXT NOT NULL,
    "session_label" TEXT,
    "status" "TableSessionStatus" NOT NULL DEFAULT 'PENDING_OPEN',
    "join_code_hash" TEXT,
    "join_code_plain" TEXT,
    "opened_by_device_token" TEXT,
    "opened_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_by_staff_id" TEXT,
    "closed_at" TIMESTAMPTZ(6),
    "subtotal_minor" INTEGER NOT NULL DEFAULT 0,
    "discount_minor" INTEGER NOT NULL DEFAULT 0,
    "discount_type" "DiscountType" NOT NULL DEFAULT 'NONE',
    "discount_reason" TEXT,
    "tax_total_minor" INTEGER NOT NULL DEFAULT 0,
    "final_total_minor" INTEGER NOT NULL DEFAULT 0,
    "paid_total_minor" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "table_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "table_session_participants" (
    "id" TEXT NOT NULL,
    "table_session_id" TEXT NOT NULL,
    "device_token" TEXT NOT NULL,
    "guest_name" TEXT,
    "is_host" BOOLEAN NOT NULL DEFAULT false,
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "table_session_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "table_session_tables" (
    "id" TEXT NOT NULL,
    "table_session_id" TEXT NOT NULL,
    "table_id" TEXT NOT NULL,

    CONSTRAINT "table_session_tables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_requests" (
    "id" TEXT NOT NULL,
    "table_session_id" TEXT NOT NULL,
    "table_id" TEXT NOT NULL,
    "request_type" "ServiceRequestType" NOT NULL,
    "status" "ServiceRequestStatus" NOT NULL DEFAULT 'PENDING',
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attended_by_staff_id" TEXT,
    "attended_at" TIMESTAMPTZ(6),

    CONSTRAINT "service_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "business_date" DATE NOT NULL,
    "order_number" TEXT NOT NULL,
    "order_type" "OrderType" NOT NULL,
    "table_session_id" TEXT,
    "round_number" INTEGER,
    "pickup_token" TEXT,
    "customer_name" TEXT,
    "customer_phone" TEXT,
    "placed_by_device_token" TEXT,
    "entered_by_staff_id" TEXT,
    "attempt_id" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL,
    "subtotal_minor" INTEGER NOT NULL DEFAULT 0,
    "tax_total_minor" INTEGER NOT NULL DEFAULT 0,
    "grand_total_minor" INTEGER NOT NULL DEFAULT 0,
    "undo_deadline_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "cancel_request_status" "CancelRequestStatus" NOT NULL DEFAULT 'NONE',
    "cancel_request_reason" TEXT,
    "cancel_requested_at" TIMESTAMPTZ(6),
    "cancel_resolved_by_staff_id" TEXT,
    "approved_by_staff_id" TEXT,
    "cancel_reason" TEXT,
    "cancelled_by_actor" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_to_kitchen_at" TIMESTAMPTZ(6),
    "ready_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "customer_id" TEXT,
    "delivery_address_id" TEXT,
    "delivery_fee_minor" INTEGER,
    "packaging_fee_minor" INTEGER,
    "rider_id" TEXT,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "menu_item_id" TEXT NOT NULL,
    "menu_group_id" TEXT NOT NULL,
    "item_name_snapshot" TEXT NOT NULL,
    "unit_price_snapshot_minor" INTEGER NOT NULL,
    "tax_rate_bps_snapshot" INTEGER NOT NULL,
    "tax_slab_name_snapshot" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "cooking_note" TEXT,
    "kitchen_status" "OrderItemKitchenStatus" NOT NULL DEFAULT 'QUEUED',
    "void_reason" TEXT,
    "voided_by_staff_id" TEXT,
    "line_total_minor" INTEGER NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_item_modifiers" (
    "id" TEXT NOT NULL,
    "order_item_id" TEXT NOT NULL,
    "modifier_option_id" TEXT,
    "group_name_snapshot" TEXT NOT NULL,
    "option_name_snapshot" TEXT NOT NULL,
    "price_delta_snapshot_minor" INTEGER NOT NULL,

    CONSTRAINT "order_item_modifiers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blocked_devices" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "device_token" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "blocked_by_staff_id" TEXT NOT NULL,
    "blocked_until" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blocked_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_sequences" (
    "restaurant_id" TEXT NOT NULL,
    "fiscal_year" TEXT NOT NULL,
    "doc_type" "InvoiceDocType" NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "invoice_sequences_pkey" PRIMARY KEY ("restaurant_id","fiscal_year","doc_type")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "table_session_id" TEXT,
    "takeaway_order_id" TEXT,
    "subtotal_minor" INTEGER NOT NULL,
    "discount_minor" INTEGER NOT NULL DEFAULT 0,
    "tax_breakdown_json" JSONB NOT NULL,
    "grand_total_minor" INTEGER NOT NULL,
    "customer_contact_for_receipt" TEXT,
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "issued_by_staff_id" TEXT,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "invoice_id" TEXT,
    "table_session_id" TEXT,
    "takeaway_order_id" TEXT,
    "method" "PaymentMethod" NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "gateway_order_id" TEXT,
    "gateway_payment_id" TEXT,
    "recorded_by_staff_id" TEXT,
    "paid_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_notes" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "credit_note_number" TEXT NOT NULL,
    "original_invoice_id" TEXT NOT NULL,
    "refund_amount_minor" INTEGER NOT NULL,
    "tax_reversed_minor" INTEGER NOT NULL,
    "refund_method" "RefundMethod" NOT NULL,
    "reason" TEXT NOT NULL,
    "approved_by_manager_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_drawer_shifts" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "opened_by_staff_id" TEXT NOT NULL,
    "opened_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "opening_float_minor" INTEGER NOT NULL,
    "closed_by_staff_id" TEXT,
    "closed_at" TIMESTAMPTZ(6),
    "expected_cash_minor" INTEGER,
    "actual_counted_cash_minor" INTEGER,
    "variance_minor" INTEGER,
    "status" "CashDrawerShiftStatus" NOT NULL DEFAULT 'OPEN',

    CONSTRAINT "cash_drawer_shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_drawer_movements" (
    "id" TEXT NOT NULL,
    "shift_id" TEXT NOT NULL,
    "movement_type" "CashDrawerMovementType" NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "recorded_by_staff_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cash_drawer_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "actor_type" "AuditActorType" NOT NULL DEFAULT 'STAFF',
    "actor_staff_id" TEXT,
    "approver_manager_id" TEXT,
    "entity_type" "AuditEntityType" NOT NULL,
    "entity_id" TEXT NOT NULL,
    "action_type" "AuditActionType" NOT NULL,
    "reason_code" "AuditReasonCode" NOT NULL,
    "reason_note" TEXT,
    "monetary_impact_minor" INTEGER NOT NULL DEFAULT 0,
    "metadata_json" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meal_ratings" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "stars" INTEGER NOT NULL,
    "comment" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meal_ratings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "restaurants_slug_key" ON "restaurants"("slug");

-- CreateIndex
CREATE INDEX "operating_hours_restaurant_id_day_of_week_idx" ON "operating_hours"("restaurant_id", "day_of_week");

-- CreateIndex
CREATE INDEX "tax_slabs_restaurant_id_idx" ON "tax_slabs"("restaurant_id");

-- CreateIndex
CREATE INDEX "tax_components_tax_slab_id_idx" ON "tax_components"("tax_slab_id");

-- CreateIndex
CREATE INDEX "registered_devices_restaurant_id_idx" ON "registered_devices"("restaurant_id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_users_email_key" ON "staff_users"("email");

-- CreateIndex
CREATE INDEX "staff_users_restaurant_id_is_active_idx" ON "staff_users"("restaurant_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "staff_shifts_staff_id_day_of_week_key" ON "staff_shifts"("staff_id", "day_of_week");

-- CreateIndex
CREATE INDEX "attendance_logs_business_date_idx" ON "attendance_logs"("business_date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_logs_staff_id_business_date_key" ON "attendance_logs"("staff_id", "business_date");

-- CreateIndex
CREATE INDEX "menu_groups_restaurant_id_sort_order_idx" ON "menu_groups"("restaurant_id", "sort_order");

-- CreateIndex
CREATE INDEX "menu_categories_restaurant_id_group_id_sort_order_idx" ON "menu_categories"("restaurant_id", "group_id", "sort_order");

-- CreateIndex
CREATE INDEX "menu_items_restaurant_id_category_id_is_active_idx" ON "menu_items"("restaurant_id", "category_id", "is_active");

-- CreateIndex
CREATE INDEX "modifier_groups_restaurant_id_idx" ON "modifier_groups"("restaurant_id");

-- CreateIndex
CREATE INDEX "modifier_options_modifier_group_id_sort_order_idx" ON "modifier_options"("modifier_group_id", "sort_order");

-- CreateIndex
CREATE INDEX "floor_zones_restaurant_id_sort_order_idx" ON "floor_zones"("restaurant_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "tables_qr_token_key" ON "tables"("qr_token");

-- CreateIndex
CREATE INDEX "tables_restaurant_id_floor_zone_id_idx" ON "tables"("restaurant_id", "floor_zone_id");

-- CreateIndex
CREATE INDEX "table_sessions_restaurant_id_status_idx" ON "table_sessions"("restaurant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "table_session_participants_table_session_id_device_token_key" ON "table_session_participants"("table_session_id", "device_token");

-- CreateIndex
CREATE INDEX "table_session_tables_table_id_table_session_id_idx" ON "table_session_tables"("table_id", "table_session_id");

-- CreateIndex
CREATE UNIQUE INDEX "table_session_tables_table_session_id_table_id_key" ON "table_session_tables"("table_session_id", "table_id");

-- CreateIndex
CREATE INDEX "service_requests_table_session_id_status_idx" ON "service_requests"("table_session_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "orders_attempt_id_key" ON "orders"("attempt_id");

-- CreateIndex
CREATE INDEX "orders_restaurant_id_status_created_at_idx" ON "orders"("restaurant_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "orders_restaurant_id_business_date_pickup_token_idx" ON "orders"("restaurant_id", "business_date", "pickup_token");

-- CreateIndex
CREATE INDEX "orders_table_session_id_idx" ON "orders"("table_session_id");

-- CreateIndex
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");

-- CreateIndex
CREATE INDEX "order_items_menu_group_id_kitchen_status_idx" ON "order_items"("menu_group_id", "kitchen_status");

-- CreateIndex
CREATE INDEX "order_item_modifiers_order_item_id_idx" ON "order_item_modifiers"("order_item_id");

-- CreateIndex
CREATE INDEX "blocked_devices_restaurant_id_device_token_blocked_until_idx" ON "blocked_devices"("restaurant_id", "device_token", "blocked_until");

-- CreateIndex
CREATE INDEX "invoices_restaurant_id_issued_at_idx" ON "invoices"("restaurant_id", "issued_at");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_restaurant_id_invoice_number_key" ON "invoices"("restaurant_id", "invoice_number");

-- CreateIndex
CREATE INDEX "payments_restaurant_id_paid_at_idx" ON "payments"("restaurant_id", "paid_at");

-- CreateIndex
CREATE INDEX "payments_gateway_order_id_idx" ON "payments"("gateway_order_id");

-- CreateIndex
CREATE INDEX "credit_notes_restaurant_id_created_at_idx" ON "credit_notes"("restaurant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "credit_notes_restaurant_id_credit_note_number_key" ON "credit_notes"("restaurant_id", "credit_note_number");

-- CreateIndex
CREATE INDEX "cash_drawer_shifts_restaurant_id_status_idx" ON "cash_drawer_shifts"("restaurant_id", "status");

-- CreateIndex
CREATE INDEX "cash_drawer_movements_shift_id_idx" ON "cash_drawer_movements"("shift_id");

-- CreateIndex
CREATE INDEX "audit_logs_restaurant_id_created_at_idx" ON "audit_logs"("restaurant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "meal_ratings_invoice_id_key" ON "meal_ratings"("invoice_id");

-- CreateIndex
CREATE INDEX "meal_ratings_restaurant_id_created_at_idx" ON "meal_ratings"("restaurant_id", "created_at");

-- AddForeignKey
ALTER TABLE "operating_hours" ADD CONSTRAINT "operating_hours_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_slabs" ADD CONSTRAINT "tax_slabs_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_components" ADD CONSTRAINT "tax_components_tax_slab_id_fkey" FOREIGN KEY ("tax_slab_id") REFERENCES "tax_slabs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registered_devices" ADD CONSTRAINT "registered_devices_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_users" ADD CONSTRAINT "staff_users_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_logs" ADD CONSTRAINT "attendance_logs_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_logs" ADD CONSTRAINT "attendance_logs_registered_device_id_fkey" FOREIGN KEY ("registered_device_id") REFERENCES "registered_devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_logs" ADD CONSTRAINT "attendance_logs_edited_by_manager_id_fkey" FOREIGN KEY ("edited_by_manager_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_groups" ADD CONSTRAINT "menu_groups_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_categories" ADD CONSTRAINT "menu_categories_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_categories" ADD CONSTRAINT "menu_categories_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "menu_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_categories" ADD CONSTRAINT "menu_categories_tax_slab_id_fkey" FOREIGN KEY ("tax_slab_id") REFERENCES "tax_slabs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "menu_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "modifier_groups" ADD CONSTRAINT "modifier_groups_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "modifier_options" ADD CONSTRAINT "modifier_options_modifier_group_id_fkey" FOREIGN KEY ("modifier_group_id") REFERENCES "modifier_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_modifier_groups" ADD CONSTRAINT "menu_item_modifier_groups_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_modifier_groups" ADD CONSTRAINT "menu_item_modifier_groups_modifier_group_id_fkey" FOREIGN KEY ("modifier_group_id") REFERENCES "modifier_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "floor_zones" ADD CONSTRAINT "floor_zones_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tables" ADD CONSTRAINT "tables_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tables" ADD CONSTRAINT "tables_floor_zone_id_fkey" FOREIGN KEY ("floor_zone_id") REFERENCES "floor_zones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_sessions" ADD CONSTRAINT "table_sessions_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_sessions" ADD CONSTRAINT "table_sessions_primary_table_id_fkey" FOREIGN KEY ("primary_table_id") REFERENCES "tables"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_sessions" ADD CONSTRAINT "table_sessions_approved_by_staff_id_fkey" FOREIGN KEY ("approved_by_staff_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_session_participants" ADD CONSTRAINT "table_session_participants_table_session_id_fkey" FOREIGN KEY ("table_session_id") REFERENCES "table_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_session_tables" ADD CONSTRAINT "table_session_tables_table_session_id_fkey" FOREIGN KEY ("table_session_id") REFERENCES "table_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_session_tables" ADD CONSTRAINT "table_session_tables_table_id_fkey" FOREIGN KEY ("table_id") REFERENCES "tables"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "service_requests_table_session_id_fkey" FOREIGN KEY ("table_session_id") REFERENCES "table_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "service_requests_table_id_fkey" FOREIGN KEY ("table_id") REFERENCES "tables"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "service_requests_attended_by_staff_id_fkey" FOREIGN KEY ("attended_by_staff_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_table_session_id_fkey" FOREIGN KEY ("table_session_id") REFERENCES "table_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_entered_by_staff_id_fkey" FOREIGN KEY ("entered_by_staff_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_approved_by_staff_id_fkey" FOREIGN KEY ("approved_by_staff_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_cancel_resolved_by_staff_id_fkey" FOREIGN KEY ("cancel_resolved_by_staff_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_menu_group_id_fkey" FOREIGN KEY ("menu_group_id") REFERENCES "menu_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_voided_by_staff_id_fkey" FOREIGN KEY ("voided_by_staff_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item_modifiers" ADD CONSTRAINT "order_item_modifiers_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item_modifiers" ADD CONSTRAINT "order_item_modifiers_modifier_option_id_fkey" FOREIGN KEY ("modifier_option_id") REFERENCES "modifier_options"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocked_devices" ADD CONSTRAINT "blocked_devices_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocked_devices" ADD CONSTRAINT "blocked_devices_blocked_by_staff_id_fkey" FOREIGN KEY ("blocked_by_staff_id") REFERENCES "staff_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_sequences" ADD CONSTRAINT "invoice_sequences_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_table_session_id_fkey" FOREIGN KEY ("table_session_id") REFERENCES "table_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_takeaway_order_id_fkey" FOREIGN KEY ("takeaway_order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_issued_by_staff_id_fkey" FOREIGN KEY ("issued_by_staff_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_table_session_id_fkey" FOREIGN KEY ("table_session_id") REFERENCES "table_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_takeaway_order_id_fkey" FOREIGN KEY ("takeaway_order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_recorded_by_staff_id_fkey" FOREIGN KEY ("recorded_by_staff_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_original_invoice_id_fkey" FOREIGN KEY ("original_invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_approved_by_manager_id_fkey" FOREIGN KEY ("approved_by_manager_id") REFERENCES "staff_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_drawer_shifts" ADD CONSTRAINT "cash_drawer_shifts_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_drawer_shifts" ADD CONSTRAINT "cash_drawer_shifts_opened_by_staff_id_fkey" FOREIGN KEY ("opened_by_staff_id") REFERENCES "staff_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_drawer_shifts" ADD CONSTRAINT "cash_drawer_shifts_closed_by_staff_id_fkey" FOREIGN KEY ("closed_by_staff_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_drawer_movements" ADD CONSTRAINT "cash_drawer_movements_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "cash_drawer_shifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_drawer_movements" ADD CONSTRAINT "cash_drawer_movements_recorded_by_staff_id_fkey" FOREIGN KEY ("recorded_by_staff_id") REFERENCES "staff_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_staff_id_fkey" FOREIGN KEY ("actor_staff_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_approver_manager_id_fkey" FOREIGN KEY ("approver_manager_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meal_ratings" ADD CONSTRAINT "meal_ratings_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meal_ratings" ADD CONSTRAINT "meal_ratings_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Append these partial unique indexes to the first generated Prisma migration.sql
-- (Prisma schema syntax does not natively support WHERE clauses on @@unique).

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_gateway_id
  ON payments(gateway_payment_id)
  WHERE gateway_payment_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_daily_pickup_token
  ON orders(restaurant_id, business_date, pickup_token)
  WHERE pickup_token IS NOT NULL;
