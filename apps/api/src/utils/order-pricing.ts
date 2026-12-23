import {
  calculateDiscountMinor,
  calculateTax,
  type DiscountType,
  type TaxComponentAmount,
} from '@food-platform/shared';
import { OrderItemKitchenStatus, OrderStatus, Prisma } from '@prisma/client';

export interface TaxSlabWithComponents {
  id: string;
  name: string;
  total_rate_bps: number;
  components: Array<{ component_name: string; rate_bps: number }>;
}

export interface SnapshotTaxItem {
  tax_slab_name_snapshot: string;
  tax_rate_bps_snapshot: number;
  line_total_minor: number;
}

/**
 * Shared helper to compute subtotal (excl. tax), total tax, grand total, and merged
 * component breakdown from snapshot order items + optional session discount.
 * Uses remainder adjustment when pro-rating discounts across multiple tax slabs.
 */
export function computeGroupedTaxBreakdown(
  items: readonly SnapshotTaxItem[],
  taxSlabs: readonly TaxSlabWithComponents[],
  taxInclusive: boolean,
  discountMinor: number = 0
): {
  grossItemsTotalMinor: number;
  clampedDiscountMinor: number;
  subtotalExclTaxMinor: number;
  taxTotalMinor: number;
  finalTotalMinor: number;
  taxBreakdown: TaxComponentAmount[];
} {
  const grossItemsTotalMinor = items.reduce(
    (sum, item) => sum + item.line_total_minor,
    0
  );
  const clampedDiscountMinor = Math.max(
    0,
    Math.min(grossItemsTotalMinor, discountMinor)
  );

  const slabTotals = new Map<
    string,
    { name: string; rateBps: number; amountMinor: number }
  >();

  for (const item of items) {
    const key = `${item.tax_slab_name_snapshot}::${item.tax_rate_bps_snapshot}`;
    const existing = slabTotals.get(key);
    if (existing) {
      existing.amountMinor += item.line_total_minor;
    } else {
      slabTotals.set(key, {
        name: item.tax_slab_name_snapshot,
        rateBps: item.tax_rate_bps_snapshot,
        amountMinor: item.line_total_minor,
      });
    }
  }

  let subtotalExclTaxMinor = 0;
  let taxTotalMinor = 0;
  let finalTotalMinor = 0;
  const taxBreakdownMap = new Map<string, TaxComponentAmount>();

  const slabList = Array.from(slabTotals.values());
  let allocatedDiscount = 0;

  for (let i = 0; i < slabList.length; i++) {
    const group = slabList[i];
    const isLast = i === slabList.length - 1;
    const proRatedDiscount =
      grossItemsTotalMinor > 0
        ? isLast
          ? clampedDiscountMinor - allocatedDiscount
          : Math.round(
              (clampedDiscountMinor * group.amountMinor) / grossItemsTotalMinor
            )
        : 0;
    allocatedDiscount += proRatedDiscount;

    const netGroupAmount = Math.max(0, group.amountMinor - proRatedDiscount);
    const matchingSlab = taxSlabs.find(
      (s) => s.name === group.name && s.total_rate_bps === group.rateBps
    );

    const taxResult = calculateTax(
      netGroupAmount,
      {
        id: matchingSlab?.id ?? 'snapshot',
        name: group.name,
        totalRateBps: group.rateBps,
        components:
          matchingSlab?.components.map((c) => ({
            name: c.component_name,
            rateBps: c.rate_bps,
          })) ?? [],
      },
      taxInclusive
    );

    subtotalExclTaxMinor += taxResult.taxableBaseMinor;
    taxTotalMinor += taxResult.totalTaxMinor;
    finalTotalMinor += taxResult.grossTotalMinor;

    for (const comp of taxResult.components) {
      const compKey = `${comp.name} ${comp.rateBps / 100}%`;
      const prev = taxBreakdownMap.get(compKey);
      if (prev) {
        prev.amountMinor += comp.amountMinor;
      } else {
        taxBreakdownMap.set(compKey, {
          name: compKey,
          rateBps: comp.rateBps,
          amountMinor: comp.amountMinor,
        });
      }
    }
  }

  return {
    grossItemsTotalMinor,
    clampedDiscountMinor,
    subtotalExclTaxMinor,
    taxTotalMinor,
    finalTotalMinor,
    taxBreakdown: Array.from(taxBreakdownMap.values()),
  };
}

/**
 * Recompute subtotal, discount, per-slab tax, and final_total_minor for a TableSession
 * directly from non-cancelled/non-rejected/non-voided OrderItems in the database.
 */
export async function recomputeTableSessionTotals(
  tx: Prisma.TransactionClient,
  tableSessionId: string
) {
  const session = await tx.tableSession.findUniqueOrThrow({
    where: { id: tableSessionId },
    include: {
      restaurant: {
        select: {
          tax_inclusive_pricing: true,
          tax_slabs: {
            where: { is_active: true },
            include: { components: true },
          },
        },
      },
      orders: {
        where: {
          status: {
            notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED],
          },
        },
        include: {
          items: {
            where: {
              kitchen_status: { not: OrderItemKitchenStatus.VOIDED },
            },
          },
        },
      },
    },
  });

  const activeItems = session.orders.flatMap((o) => o.items);
  const calc = computeGroupedTaxBreakdown(
    activeItems,
    session.restaurant.tax_slabs,
    session.restaurant.tax_inclusive_pricing,
    session.discount_minor
  );

  const updated = await tx.tableSession.update({
    where: { id: tableSessionId },
    data: {
      subtotal_minor: calc.grossItemsTotalMinor,
      discount_minor: calc.clampedDiscountMinor,
      tax_total_minor: calc.taxTotalMinor,
      final_total_minor: calc.finalTotalMinor,
    },
  });

  return {
    session: updated,
    subtotal_excl_tax_minor: calc.subtotalExclTaxMinor,
    tax_breakdown: calc.taxBreakdown,
  };
}

export { calculateDiscountMinor, type DiscountType };
