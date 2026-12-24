import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  CartLineItem,
  PersistedGuestTableSession,
  PersistedTakeawayOrder,
  StoredCart,
} from './types';

const DEVICE_TOKEN_KEY = 'dineflow_guest_device_token_v1';
const CART_STORAGE_KEY = 'dineflow_customer_cart_v1';
const DINE_IN_STORAGE_PREFIX = 'dineflow_table_session_v1:';
const ACTIVE_DINE_IN_TOKEN_KEY = 'dineflow_active_table_token_v1';
const TAKEAWAY_STORAGE_KEY = 'dineflow_takeaway_order_v1';

function generateUuidV4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function createAttemptUuid(): string {
  return generateUuidV4();
}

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

export async function getOrCreateGuestDeviceToken(): Promise<string> {
  const existing = await AsyncStorage.getItem(DEVICE_TOKEN_KEY);
  if (existing) return existing;
  const fresh = generateUuidV4();
  await AsyncStorage.setItem(DEVICE_TOKEN_KEY, fresh);
  return fresh;
}

export async function loadCart(): Promise<StoredCart | null> {
  const raw = await AsyncStorage.getItem(CART_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredCart;
  } catch {
    return null;
  }
}

export async function saveCart(cart: StoredCart): Promise<void> {
  await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
}

export async function clearCart(): Promise<void> {
  await AsyncStorage.removeItem(CART_STORAGE_KEY);
}

export async function getGuestTableSession(
  tableToken: string
): Promise<PersistedGuestTableSession | null> {
  const raw = await AsyncStorage.getItem(
    `${DINE_IN_STORAGE_PREFIX}${tableToken}`
  );
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PersistedGuestTableSession;
  } catch {
    return null;
  }
}

export async function getLatestGuestTableSession(): Promise<PersistedGuestTableSession | null> {
  const activeToken = await AsyncStorage.getItem(ACTIVE_DINE_IN_TOKEN_KEY);
  if (!activeToken) return null;
  return getGuestTableSession(activeToken);
}

export async function setGuestTableSession(
  session: PersistedGuestTableSession
): Promise<void> {
  await AsyncStorage.multiSet([
    [`${DINE_IN_STORAGE_PREFIX}${session.tableToken}`, JSON.stringify(session)],
    [ACTIVE_DINE_IN_TOKEN_KEY, session.tableToken],
  ]);
}

export async function clearGuestTableSession(tableToken: string): Promise<void> {
  const activeToken = await AsyncStorage.getItem(ACTIVE_DINE_IN_TOKEN_KEY);
  await AsyncStorage.removeItem(`${DINE_IN_STORAGE_PREFIX}${tableToken}`);
  if (activeToken === tableToken) {
    await AsyncStorage.removeItem(ACTIVE_DINE_IN_TOKEN_KEY);
  }
}

export async function getGuestTakeawayOrder(): Promise<PersistedTakeawayOrder | null> {
  const raw = await AsyncStorage.getItem(TAKEAWAY_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PersistedTakeawayOrder;
  } catch {
    return null;
  }
}

export async function setGuestTakeawayOrder(
  order: PersistedTakeawayOrder
): Promise<void> {
  await AsyncStorage.setItem(TAKEAWAY_STORAGE_KEY, JSON.stringify(order));
}

export async function clearGuestTakeawayOrder(): Promise<void> {
  await AsyncStorage.removeItem(TAKEAWAY_STORAGE_KEY);
}
