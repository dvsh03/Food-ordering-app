import type {
  OrderType,
  PublicMenuItemDTO,
} from '@food-platform/shared';

export interface MenuCategoryBlock {
  id: string;
  name: string;
  sort_order: number;
  tax_slab: { id: string; name: string; total_rate_bps: number } | null;
  items: Array<
    PublicMenuItemDTO & {
      stock_mode?: string;
      stock_count?: number | null;
    }
  >;
}

export interface MenuGroupBlock {
  id: string;
  name: string;
  sort_order: number;
  categories: MenuCategoryBlock[];
}

export interface RestaurantHeader {
  id: string;
  slug: string;
  name: string;
  logo_url?: string | null;
  brand_color_hex?: string;
  currency_code: string;
  tax_inclusive_pricing: boolean;
  is_open_now: boolean;
  is_paused: boolean;
  pause_message: string | null;
}

export interface ActiveTableSessionSummary {
  id: string;
  session_label: string;
  status: string;
  requires_join_code: boolean;
  opened_at?: string;
  is_stale_warning?: boolean;
}

export interface TableInfoSummary {
  id: string;
  table_name: string;
  seat_capacity?: number;
  floor_name: string;
}

export interface CartModifierSnapshot {
  id: string;
  groupName: string;
  name: string;
  priceDeltaMinor: number;
}

export interface CartLineItem {
  lineKey: string;
  menuItemId: string;
  name: string;
  imageUrl: string | null;
  dietaryType: string;
  basePriceMinor: number;
  quantity: number;
  modifiers: CartModifierSnapshot[];
  cookingNote: string;
  taxRateBps: number;
  taxSlabName: string;
}

export interface StoredCart {
  orderType: typeof OrderType.DINE_IN | typeof OrderType.TAKEAWAY;
  tableToken: string | null;
  tableName: string | null;
  items: CartLineItem[];
  updatedAt: string;
}

export interface PersistedGuestTableSession {
  tableToken: string;
  tableSessionId: string;
  guestSessionToken: string;
  tableName: string;
  floorName: string;
  guestName?: string;
}

export interface PersistedTakeawayOrder {
  orderId: string;
  pickupToken: string;
  orderNumber: string;
}

export interface OrderItemModifierSnapshot {
  id: string;
  option_name_snapshot: string;
  price_delta_snapshot_minor: number;
}

export interface OrderItemSnapshot {
  id: string;
  item_name_snapshot: string;
  quantity: number;
  cooking_note: string | null;
  kitchen_status: string;
  line_total_minor: number;
  modifiers: OrderItemModifierSnapshot[];
}

export interface TrackedOrder {
  id: string;
  order_number: string;
  order_type: string;
  round_number: number | null;
  pickup_token: string | null;
  status: string;
  cancel_request_status?: string;
  grand_total_minor: number;
  undo_deadline_at: string | null;
  created_at: string;
  items: OrderItemSnapshot[];
  invoices?: Array<{ id: string; invoice_number: string }>;
}

export interface SessionHubPayload {
  session: {
    id: string;
    session_label: string;
    status: string;
    join_code_plain: string | null;
    subtotal_minor: number;
    discount_minor: number;
    tax_total_minor: number;
    final_total_minor: number;
    paid_total_minor: number;
    remaining_balance_minor: number;
    restaurant: {
      id: string;
      name: string;
      currency_code: string;
    };
    tables: Array<{ id: string; table_name: string; floor_name: string }>;
    orders: TrackedOrder[];
    pending_service_requests?: Array<{
      id: string;
      request_type: string;
      requested_at: string;
    }>;
    latest_invoice?: {
      id: string;
      invoice_number: string;
      grand_total_minor: number;
      issued_at: string;
    } | null;
  };
}
