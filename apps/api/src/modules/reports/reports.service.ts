import { ApiErrorCode } from '@food-platform/shared';
import {
  CashDrawerShiftStatus,
  OrderItemKitchenStatus,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  TableSessionStatus,
} from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';
import { getUtcRangeForLocalDates } from '../../utils/store-status.js';

function resolveUtcDayBounds(
  timezone: string,
  fromStr?: string,
  toStr?: string
): { start: Date; end: Date; fromLabel: string; toLabel: string } {
  try {
    return getUtcRangeForLocalDates(timezone, fromStr, toStr);
  } catch (err) {
    throw new AppError(
      400,
      ApiErrorCode.VALIDATION_ERROR,
      err instanceof Error ? err.message : 'Invalid date format. Expected YYYY-MM-DD.'
    );
  }
}

export function buildCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>
): string {
  const escapeCell = (val: string | number | null | undefined): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  return [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');
}

export async function getDailyClosingReport(
  restaurantId: string,
  dateStr?: string
) {
  const restaurant = await prisma.restaurant.findUniqueOrThrow({
    where: { id: restaurantId },
    select: { timezone: true, currency_code: true },
  });

  const { start, end, fromLabel } = resolveUtcDayBounds(
    restaurant.timezone,
    dateStr,
    dateStr
  );

  const [
    invoices,
    payments,
    creditNotes,
    drawerShifts,
    auditLogs,
    servedWithoutInvoice,
    idleOpenSessions,
  ] = await Promise.all([
    prisma.invoice.findMany({
      where: { restaurant_id: restaurantId, issued_at: { gte: start, lte: end } },
      include: {
        table_session: { select: { id: true } },
        takeaway_order: { select: { id: true } },
      },
    }),
    prisma.payment.findMany({
      where: {
        restaurant_id: restaurantId,
        status: PaymentStatus.CAPTURED,
        paid_at: { gte: start, lte: end },
      },
    }),
    prisma.creditNote.findMany({
      where: {
        restaurant_id: restaurantId,
        created_at: { gte: start, lte: end },
      },
    }),
    prisma.cashDrawerShift.findMany({
      where: {
        restaurant_id: restaurantId,
        opened_at: { gte: start, lte: end },
      },
    }),
    prisma.auditLog.findMany({
      where: {
        restaurant_id: restaurantId,
        created_at: { gte: start, lte: end },
      },
    }),
    prisma.order.count({
      where: {
        restaurant_id: restaurantId,
        status: OrderStatus.SERVED_OR_PICKED_UP,
        created_at: { gte: start, lte: end },
        invoices: { none: {} },
        OR: [
          { table_session_id: null },
          {
            table_session: {
              status: TableSessionStatus.PAID_CLOSED,
              invoices: { none: {} },
            },
          },
        ],
      },
    }),
    prisma.tableSession.count({
      where: {
        restaurant_id: restaurantId,
        status: TableSessionStatus.OPEN,
        opened_at: { lt: new Date(Date.now() - 90 * 60 * 1000) },
      },
    }),
  ]);

  const paymentBreakdown: Record<string, number> = {
    CASH: 0,
    UPI_ONLINE: 0,
    CARD_ONLINE: 0,
    CARD_POS_MACHINE: 0,
    UPI_COUNTER_QR: 0,
  };

  for (const p of payments) {
    paymentBreakdown[p.method] = (paymentBreakdown[p.method] ?? 0) + p.amount_minor;
  }

  let dineInRevenueMinor = 0;
  let takeawayRevenueMinor = 0;
  let grossSubtotalMinor = 0;
  let discountTotalMinor = 0;
  let grandTotalMinor = 0;

  for (const inv of invoices) {
    grossSubtotalMinor += inv.subtotal_minor;
    discountTotalMinor += inv.discount_minor;
    grandTotalMinor += inv.grand_total_minor;
    if (inv.table_session_id) dineInRevenueMinor += inv.grand_total_minor;
    else if (inv.takeaway_order_id) takeawayRevenueMinor += inv.grand_total_minor;
  }

  const totalRefundsMinor = creditNotes.reduce(
    (s, cn) => s + cn.refund_amount_minor,
    0
  );
  const netRevenueMinor = Math.max(0, grandTotalMinor - totalRefundsMinor);

  const closedDrawersWithVariance = drawerShifts.filter(
    (d) =>
      d.status === CashDrawerShiftStatus.CLOSED &&
      (d.variance_minor ?? 0) !== 0
  );

  return {
    date: fromLabel,
    currency_code: restaurant.currency_code,
    totals: {
      invoice_count: invoices.length,
      gross_subtotal_minor: grossSubtotalMinor,
      discount_total_minor: discountTotalMinor,
      grand_total_minor: grandTotalMinor,
      refunds_minor: totalRefundsMinor,
      net_revenue_minor: netRevenueMinor,
      dine_in_revenue_minor: dineInRevenueMinor,
      takeaway_revenue_minor: takeawayRevenueMinor,
    },
    payment_breakdown: paymentBreakdown,
    cash_drawer_shifts: drawerShifts,
    audit_red_flags_count: auditLogs.length,
    items_to_review: {
      served_orders_missing_invoice: servedWithoutInvoice,
      idle_open_tables_over_90m: idleOpenSessions,
      cash_drawer_variance_count: closedDrawersWithVariance.length,
    },
  };
}

export async function getSalesReport(
  restaurantId: string,
  fromStr?: string,
  toStr?: string
) {
  const restaurant = await prisma.restaurant.findUniqueOrThrow({
    where: { id: restaurantId },
    select: { timezone: true, currency_code: true },
  });
  const { start, end, fromLabel, toLabel } = resolveUtcDayBounds(
    restaurant.timezone,
    fromStr,
    toStr
  );

  const [invoices, orderItems] = await Promise.all([
    prisma.invoice.findMany({
      where: { restaurant_id: restaurantId, issued_at: { gte: start, lte: end } },
    }),
    prisma.orderItem.findMany({
      where: {
        kitchen_status: { not: OrderItemKitchenStatus.VOIDED },
        order: {
          restaurant_id: restaurantId,
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED] },
          created_at: { gte: start, lte: end },
        },
      },
      select: {
        menu_item_id: true,
        item_name_snapshot: true,
        quantity: true,
        line_total_minor: true,
      },
    }),
  ]);

  const itemAgg = new Map<
    string,
    { menu_item_id: string; name: string; quantity: number; revenue_minor: number }
  >();

  for (const item of orderItems) {
    const prev = itemAgg.get(item.menu_item_id);
    if (prev) {
      prev.quantity += item.quantity;
      prev.revenue_minor += item.line_total_minor;
    } else {
      itemAgg.set(item.menu_item_id, {
        menu_item_id: item.menu_item_id,
        name: item.item_name_snapshot,
        quantity: item.quantity,
        revenue_minor: item.line_total_minor,
      });
    }
  }

  const ranked = Array.from(itemAgg.values()).sort(
    (a, b) => b.quantity - a.quantity || b.revenue_minor - a.revenue_minor
  );

  const totalRevenueMinor = invoices.reduce(
    (s, i) => s + i.grand_total_minor,
    0
  );

  return {
    from: fromLabel,
    to: toLabel,
    currency_code: restaurant.currency_code,
    invoice_count: invoices.length,
    total_revenue_minor: totalRevenueMinor,
    average_bill_minor:
      invoices.length > 0 ? Math.round(totalRevenueMinor / invoices.length) : 0,
    top_items: ranked.slice(0, 5),
    bottom_items: [...ranked].reverse().slice(0, 5),
  };
}

export async function getAuditVoidsReport(
  restaurantId: string,
  fromStr?: string,
  toStr?: string
) {
  const restaurant = await prisma.restaurant.findUniqueOrThrow({
    where: { id: restaurantId },
    select: { timezone: true },
  });
  const { start, end, fromLabel, toLabel } = resolveUtcDayBounds(
    restaurant.timezone,
    fromStr,
    toStr
  );

  const logs = await prisma.auditLog.findMany({
    where: { restaurant_id: restaurantId, created_at: { gte: start, lte: end } },
    include: {
      actor_staff: { select: { id: true, full_name: true } },
      approver_manager: { select: { id: true, full_name: true } },
    },
    orderBy: { created_at: 'desc' },
  });

  return {
    from: fromLabel,
    to: toLabel,
    logs,
  };
}

export async function getTaxInvoicesReport(
  restaurantId: string,
  fromStr?: string,
  toStr?: string
) {
  const restaurant = await prisma.restaurant.findUniqueOrThrow({
    where: { id: restaurantId },
    select: { timezone: true },
  });
  const { start, end, fromLabel, toLabel } = resolveUtcDayBounds(
    restaurant.timezone,
    fromStr,
    toStr
  );

  const [invoices, creditNotes] = await Promise.all([
    prisma.invoice.findMany({
      where: { restaurant_id: restaurantId, issued_at: { gte: start, lte: end } },
      include: {
        payments: {
          where: { status: PaymentStatus.CAPTURED },
          select: { method: true, amount_minor: true },
        },
      },
      orderBy: { issued_at: 'asc' },
    }),
    prisma.creditNote.findMany({
      where: { restaurant_id: restaurantId, created_at: { gte: start, lte: end } },
      include: {
        original_invoice: { select: { invoice_number: true } },
      },
      orderBy: { created_at: 'asc' },
    }),
  ]);

  return {
    from: fromLabel,
    to: toLabel,
    invoices,
    credit_notes: creditNotes,
  };
}

export async function getOrderHistoryReport(
  restaurantId: string,
  filters: {
    from?: string;
    to?: string;
    order_type?: OrderType;
    payment_method?: PaymentMethod;
    staff_id?: string;
    q?: string;
  }
) {
  const restaurant = await prisma.restaurant.findUniqueOrThrow({
    where: { id: restaurantId },
    select: { timezone: true },
  });
  const { start, end, fromLabel, toLabel } = resolveUtcDayBounds(
    restaurant.timezone,
    filters.from,
    filters.to
  );

  const query = filters.q?.trim();

  const orders = await prisma.order.findMany({
    where: {
      restaurant_id: restaurantId,
      created_at: { gte: start, lte: end },
      ...(filters.order_type ? { order_type: filters.order_type } : {}),
      ...(filters.staff_id
        ? {
            OR: [
              { entered_by_staff_id: filters.staff_id },
              { approved_by_staff_id: filters.staff_id },
            ],
          }
        : {}),
      ...(filters.payment_method
        ? {
            OR: [
              {
                payments: {
                  some: {
                    method: filters.payment_method,
                    status: PaymentStatus.CAPTURED,
                  },
                },
              },
              {
                table_session: {
                  payments: {
                    some: {
                      method: filters.payment_method,
                      status: PaymentStatus.CAPTURED,
                    },
                  },
                },
              },
            ],
          }
        : {}),
      ...(query
        ? {
            OR: [
              { order_number: { contains: query, mode: 'insensitive' } },
              { pickup_token: { contains: query, mode: 'insensitive' } },
              { customer_name: { contains: query, mode: 'insensitive' } },
              { customer_phone: { contains: query, mode: 'insensitive' } },
              {
                invoices: {
                  some: {
                    invoice_number: { contains: query, mode: 'insensitive' },
                  },
                },
              },
              {
                table_session: {
                  invoices: {
                    some: {
                      invoice_number: { contains: query, mode: 'insensitive' },
                    },
                  },
                },
              },
            ],
          }
        : {}),
    },
    include: {
      items: { select: { item_name_snapshot: true, quantity: true, line_total_minor: true } },
      invoices: { select: { id: true, invoice_number: true, issued_at: true } },
      table_session: {
        select: {
          id: true,
          invoices: { select: { id: true, invoice_number: true, issued_at: true } },
          payments: {
            where: { status: PaymentStatus.CAPTURED },
            select: { method: true, amount_minor: true },
          },
        },
      },
      payments: {
        where: { status: PaymentStatus.CAPTURED },
        select: { method: true, amount_minor: true },
      },
    },
    orderBy: { created_at: 'desc' },
    take: 200,
  });

  return {
    from: fromLabel,
    to: toLabel,
    orders,
  };
}

export async function getMenuPerformanceReport(
  restaurantId: string,
  fromStr?: string,
  toStr?: string
) {
  const restaurant = await prisma.restaurant.findUniqueOrThrow({
    where: { id: restaurantId },
    select: { timezone: true, currency_code: true },
  });
  const { start, end, fromLabel, toLabel } = resolveUtcDayBounds(
    restaurant.timezone,
    fromStr,
    toStr
  );

  const items = await prisma.orderItem.findMany({
    where: {
      kitchen_status: { not: OrderItemKitchenStatus.VOIDED },
      order: {
        restaurant_id: restaurantId,
        status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED] },
        created_at: { gte: start, lte: end },
      },
    },
    include: {
      menu_item: {
        select: {
          dietary_type: true,
          category: { select: { name: true } },
        },
      },
    },
  });

  const agg = new Map<
    string,
    {
      menu_item_id: string;
      name: string;
      category_name: string;
      dietary_type: string;
      quantity_sold: number;
      gross_revenue_minor: number;
    }
  >();

  let totalRevenueMinor = 0;

  for (const row of items) {
    totalRevenueMinor += row.line_total_minor;
    const prev = agg.get(row.menu_item_id);
    if (prev) {
      prev.quantity_sold += row.quantity;
      prev.gross_revenue_minor += row.line_total_minor;
    } else {
      agg.set(row.menu_item_id, {
        menu_item_id: row.menu_item_id,
        name: row.item_name_snapshot,
        category_name: row.menu_item.category.name,
        dietary_type: row.menu_item.dietary_type,
        quantity_sold: row.quantity,
        gross_revenue_minor: row.line_total_minor,
      });
    }
  }

  const menuItems = Array.from(agg.values())
    .sort((a, b) => b.quantity_sold - a.quantity_sold || b.gross_revenue_minor - a.gross_revenue_minor)
    .map((entry) => ({
      ...entry,
      revenue_share_percent:
        totalRevenueMinor > 0
          ? Number(((entry.gross_revenue_minor / totalRevenueMinor) * 100).toFixed(2))
          : 0,
    }));

  return {
    from: fromLabel,
    to: toLabel,
    currency_code: restaurant.currency_code,
    total_revenue_minor: totalRevenueMinor,
    items: menuItems,
  };
}
