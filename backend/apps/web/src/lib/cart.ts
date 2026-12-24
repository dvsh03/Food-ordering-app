import type { OrderType } from '@food-platform/shared';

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

const CART_STORAGE_KEY = 'dineflow_customer_cart_v1';

export function buildCartLineKey(
  menuItemId: string,
  modifierIds: string[],
  cookingNote: string
): string {
  const sortedIds = [...modifierIds].sort().join(',');
  return `${menuItemId}::${sortedIds}::${cookingNote.trim().toLowerCase()}`;
}

export function computeCartLineUnitMinor(item: CartLineItem): number {
  const modSum = item.modifiers.reduce((s, m) => s + m.priceDeltaMinor, 0);
  return item.basePriceMinor + modSum;
}

export function loadCart(): StoredCart | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(CART_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredCart;
  } catch {
    return null;
  }
}

export function saveCart(cart: StoredCart): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
}

export function clearCart(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(CART_STORAGE_KEY);
}
