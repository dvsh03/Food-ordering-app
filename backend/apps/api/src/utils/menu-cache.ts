interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

const MENU_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

class MenuCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();

  get<T>(restaurantId: string): T | null {
    const entry = this.store.get(restaurantId);
    if (!entry) return null;

    if (Date.now() > entry.expiresAtMs) {
      this.store.delete(restaurantId);
      return null;
    }

    return entry.value as T;
  }

  set<T>(restaurantId: string, value: T): void {
    this.store.set(restaurantId, {
      value,
      expiresAtMs: Date.now() + MENU_CACHE_TTL_MS,
    });
  }

  invalidate(restaurantId: string): void {
    this.store.delete(restaurantId);
  }
}

export const menuCache = new MenuCache();
