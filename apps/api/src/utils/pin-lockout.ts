import { ApiErrorCode } from '@food-platform/shared';
import { AppError } from './app-error.js';

interface AttemptBucket {
  failures: number;
  windowStartMs: number;
  lockedUntilMs: number | null;
}

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes

class PinAttemptGuard {
  private readonly buckets = new Map<string, AttemptBucket>();

  assertAllowed(key: string): void {
    const now = Date.now();
    const bucket = this.buckets.get(key);
    if (!bucket) return;

    if (bucket.lockedUntilMs !== null) {
      if (now < bucket.lockedUntilMs) {
        const retrySeconds = Math.ceil((bucket.lockedUntilMs - now) / 1000);
        throw new AppError(
          429,
          ApiErrorCode.PIN_LOCKED_OUT,
          `Too many incorrect PIN attempts. Try again in ${retrySeconds} seconds.`,
          { retry_after_seconds: retrySeconds }
        );
      }
      // Lockout expired; reset bucket
      this.buckets.delete(key);
    }
  }

  recordFailure(key: string): void {
    const now = Date.now();
    const existing = this.buckets.get(key);

    if (!existing || now - existing.windowStartMs > WINDOW_MS) {
      this.buckets.set(key, {
        failures: 1,
        windowStartMs: now,
        lockedUntilMs: null,
      });
      return;
    }

    const failures = existing.failures + 1;
    const lockedUntilMs = failures >= MAX_ATTEMPTS ? now + LOCKOUT_MS : null;
    if (lockedUntilMs !== null) {
      console.warn(`[SECURITY] PIN brute-force lockout triggered for key=${key}`);
    }

    this.buckets.set(key, {
      failures,
      windowStartMs: existing.windowStartMs,
      lockedUntilMs,
    });
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}

export const pinAttemptGuard = new PinAttemptGuard();
