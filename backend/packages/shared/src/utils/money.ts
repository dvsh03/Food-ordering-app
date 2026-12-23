import { DiscountType } from '../constants/enums.js';

const CURRENCY_LOCALES: Record<string, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'en-IE',
  GBP: 'en-GB',
  AED: 'en-AE',
};

/**
 * Format integer minor units (e.g. 14950 paise -> "₹149.50").
 * Always rounds/truncates to integer minor units before formatting.
 */
export function formatMoney(
  minorUnits: number,
  currencyCode: string = 'INR'
): string {
  const safeMinor = Math.round(minorUnits);
  const major = safeMinor / 100;
  const locale = CURRENCY_LOCALES[currencyCode] ?? 'en-IN';

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currencyCode,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(major);
}

/**
 * Calculate line total in minor units from base price, modifier deltas, and quantity.
 */
export function calculateLineTotal(
  unitPriceMinor: number,
  modifierDeltaMinors: readonly number[],
  quantity: number
): number {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error('Quantity must be a positive integer');
  }
  const modifiersSum = modifierDeltaMinors.reduce(
    (sum, delta) => sum + Math.round(delta),
    0
  );
  const singleUnitTotal = Math.round(unitPriceMinor) + modifiersSum;
  return singleUnitTotal * quantity;
}

/**
 * Calculate discount in minor units using Half-Up rounding (clamped to subtotal).
 * For PERCENT discounts, value is expressed in basis points (e.g. 1000 = 10.00%).
 */
export function calculateDiscountMinor(
  subtotalMinor: number,
  discountType: DiscountType,
  discountValue: number
): number {
  if (subtotalMinor <= 0 || discountType === DiscountType.NONE || discountValue <= 0) {
    return 0;
  }

  let computed = 0;
  if (discountType === DiscountType.FLAT) {
    computed = Math.round(discountValue);
  } else if (discountType === DiscountType.PERCENT) {
    computed = Math.round((subtotalMinor * discountValue) / 10000);
  }

  return Math.max(0, Math.min(subtotalMinor, computed));
}
