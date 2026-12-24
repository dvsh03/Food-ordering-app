const GUEST_DEVICE_TOKEN_KEY = 'dineflow_guest_device_token';

/**
 * Returns a persistent anonymous device token for customer QR/takeaway sessions.
 */
export function getOrCreateGuestDeviceToken(): string {
  if (typeof window === 'undefined') return '';

  const existing = window.localStorage.getItem(GUEST_DEVICE_TOKEN_KEY);
  if (existing && existing.length >= 8) {
    return existing;
  }

  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `dev_${crypto.randomUUID().replace(/-/g, '')}`
      : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;

  window.localStorage.setItem(GUEST_DEVICE_TOKEN_KEY, generated);
  return generated;
}
