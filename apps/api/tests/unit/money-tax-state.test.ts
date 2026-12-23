import {
  calculateDiscountMinor,
  calculateLineTotal,
  calculateTax,
  canTransitionOrder,
  canTransitionTableSession,
  DiscountType,
  formatMoney,
  OrderStatus,
  TableSessionStatus,
} from '@food-platform/shared';
import { describe, expect, it } from 'vitest';
import {
  evaluateStoreAvailability,
  getUtcRangeForLocalDates,
} from '../../src/utils/store-status.js';

describe('Money & Discount Math (Minor Units)', () => {
  it('formats paise into INR currency cleanly', () => {
    expect(formatMoney(14950, 'INR')).toContain('149.50');
    expect(formatMoney(0, 'INR')).toContain('0.00');
  });

  it('computes line total with multiple modifiers and quantity', () => {
    // Base ₹220 (22000) + Full ₹140 (14000) + Extra Mint ₹25 (2500) = ₹385 * 2 = ₹770 (77000)
    expect(calculateLineTotal(22000, [14000, 2500], 2)).toBe(77000);
  });

  it('computes flat and percentage discounts clamped to subtotal', () => {
    expect(calculateDiscountMinor(19900, DiscountType.PERCENT, 1000)).toBe(1990);
    expect(calculateDiscountMinor(10000, DiscountType.FLAT, 15000)).toBe(10000);
    expect(calculateDiscountMinor(10000, DiscountType.NONE, 5000)).toBe(0);
  });
});

describe('Tax Engine (Inclusive & Exclusive + Odd-Paise Split)', () => {
  const gst5Slab = {
    id: 'gst5',
    name: 'GST 5%',
    totalRateBps: 500,
    components: [
      { name: 'CGST', rateBps: 250 },
      { name: 'SGST', rateBps: 250 },
    ],
  };

  it('computes tax-exclusive GST 5% correctly', () => {
    const res = calculateTax(10000, gst5Slab, false);
    expect(res.taxableBaseMinor).toBe(10000);
    expect(res.totalTaxMinor).toBe(500);
    expect(res.grossTotalMinor).toBe(10500);
    expect(res.components.map((c) => c.amountMinor)).toEqual([250, 250]);
  });

  it('handles odd-paise remainder cleanly on tax-inclusive bills', () => {
    // ₹1,450.00 (145000) inclusive of 5% -> taxable 138095, tax 6905 -> 3452 + 3453 = 6905
    const res = calculateTax(145000, gst5Slab, true);
    expect(res.taxableBaseMinor).toBe(138095);
    expect(res.totalTaxMinor).toBe(6905);
    expect(res.grossTotalMinor).toBe(145000);
    expect(res.components.reduce((s, c) => s + c.amountMinor, 0)).toBe(6905);
    expect(res.components.map((c) => c.amountMinor)).toEqual([3452, 3453]);
  });
});

describe('Order & TableSession State Machines', () => {
  it('blocks backward transitions from finalized PAID_CLOSED sessions', () => {
    expect(
      canTransitionTableSession(
        TableSessionStatus.PAID_CLOSED,
        TableSessionStatus.OPEN
      )
    ).toBe(false);
    expect(
      canTransitionTableSession(
        TableSessionStatus.OPEN,
        TableSessionStatus.PAYMENT_IN_PROGRESS
      )
    ).toBe(true);
  });

  it('allows KDS Recall from READY/SERVED back to COOKING, while blocking CANCELLED -> COOKING', () => {
    expect(canTransitionOrder(OrderStatus.READY, OrderStatus.COOKING)).toBe(true);
    expect(
      canTransitionOrder(OrderStatus.SERVED_OR_PICKED_UP, OrderStatus.COOKING)
    ).toBe(true);
    expect(canTransitionOrder(OrderStatus.CANCELLED, OrderStatus.COOKING)).toBe(
      false
    );
  });
});

describe('Past-Midnight Operating Hours & Timezone Bounds (TC-02)', () => {
  const restaurant = {
    timezone: 'Asia/Kolkata',
    is_paused: false,
    pause_message: null,
    pause_until: null,
  };

  // Friday (5): 11:00 AM (660) -> 02:00 AM Saturday (1560)
  const hours = [
    {
      day_of_week: 5,
      open_time_minutes: 660,
      close_time_minutes: 1560,
      is_closed: false,
    },
    {
      day_of_week: 6,
      open_time_minutes: 660,
      close_time_minutes: 1410,
      is_closed: false,
    },
  ];

  it('keeps store open at 01:15 AM Saturday IST from Friday past-midnight slot', () => {
    // 2026-12-19 is Saturday; 01:15 AM IST = 2026-12-18T19:45:00Z
    const satEarlyMorningUtc = new Date('2026-12-18T19:45:00.000Z');
    const res = evaluateStoreAvailability(restaurant, hours, satEarlyMorningUtc);
    expect(res.is_open_now).toBe(true);
    expect(res.is_paused).toBe(false);
  });

  it('closes store at 02:15 AM Saturday IST after spillover ends', () => {
    // 02:15 AM IST Saturday = 2026-12-18T20:45:00Z
    const satAfterCloseUtc = new Date('2026-12-18T20:45:00.000Z');
    const res = evaluateStoreAvailability(restaurant, hours, satAfterCloseUtc);
    expect(res.is_open_now).toBe(false);
  });

  it('computes exact UTC bounds for Asia/Kolkata local calendar day', () => {
    const range = getUtcRangeForLocalDates(
      'Asia/Kolkata',
      '2026-12-19',
      '2026-12-19'
    );
    expect(range.start.toISOString()).toBe('2026-12-18T18:30:00.000Z');
    expect(range.end.toISOString()).toBe('2026-12-19T18:29:59.999Z');
  });
});
