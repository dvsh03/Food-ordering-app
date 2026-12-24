export interface GuestTableSessionState {
  tableToken: string;
  tableSessionId: string;
  guestSessionToken: string;
  guestName?: string;
}

export interface GuestTakeawayState {
  orderId: string;
  pickupToken: string;
}

const TABLE_SESSION_PREFIX = 'dineflow_guest_table_';
const TAKEAWAY_ORDER_KEY = 'dineflow_guest_takeaway_active';

export function getGuestTableSession(
  tableToken: string
): GuestTableSessionState | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(`${TABLE_SESSION_PREFIX}${tableToken}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GuestTableSessionState;
  } catch {
    return null;
  }
}

export function setGuestTableSession(state: GuestTableSessionState): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(
    `${TABLE_SESSION_PREFIX}${state.tableToken}`,
    JSON.stringify(state)
  );
}

export function clearGuestTableSession(tableToken: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(`${TABLE_SESSION_PREFIX}${tableToken}`);
}

export function getGuestTakeawayOrder(): GuestTakeawayState | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(TAKEAWAY_ORDER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GuestTakeawayState;
  } catch {
    return null;
  }
}

export function setGuestTakeawayOrder(state: GuestTakeawayState): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TAKEAWAY_ORDER_KEY, JSON.stringify(state));
}

export function clearGuestTakeawayOrder(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TAKEAWAY_ORDER_KEY);
}
