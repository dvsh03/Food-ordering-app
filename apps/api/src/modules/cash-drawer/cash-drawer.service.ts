import { ApiErrorCode } from '@food-platform/shared';
import {
  CashDrawerMovementType,
  CashDrawerShiftStatus,
  PaymentMethod,
  PaymentStatus,
  RefundMethod,
} from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';

async function computeDrawerSummary(shift: {
  id: string;
  restaurant_id: string;
  opened_at: Date;
  closed_at: Date | null;
  opening_float_minor: number;
  movements: Array<{
    id: string;
    movement_type: CashDrawerMovementType;
    amount_minor: number;
    reason: string;
    created_at: Date;
  }>;
}) {
  const windowEnd = shift.closed_at ?? new Date();

  const [cashPaymentsAgg, cashRefundsAgg] = await Promise.all([
    prisma.payment.aggregate({
      where: {
        restaurant_id: shift.restaurant_id,
        method: PaymentMethod.CASH,
        status: PaymentStatus.CAPTURED,
        paid_at: { gte: shift.opened_at, lte: windowEnd },
      },
      _sum: { amount_minor: true },
    }),
    prisma.creditNote.aggregate({
      where: {
        restaurant_id: shift.restaurant_id,
        refund_method: RefundMethod.CASH,
        created_at: { gte: shift.opened_at, lte: windowEnd },
      },
      _sum: { refund_amount_minor: true },
    }),
  ]);

  const cashSalesMinor = cashPaymentsAgg._sum.amount_minor ?? 0;
  const cashRefundsMinor = cashRefundsAgg._sum.refund_amount_minor ?? 0;

  let payInsMinor = 0;
  let payOutsMinor = 0;
  for (const m of shift.movements) {
    if (m.movement_type === CashDrawerMovementType.PAY_IN) {
      payInsMinor += m.amount_minor;
    } else {
      payOutsMinor += m.amount_minor;
    }
  }

  const expectedCashMinor =
    shift.opening_float_minor +
    cashSalesMinor -
    cashRefundsMinor +
    payInsMinor -
    payOutsMinor;

  return {
    cash_sales_minor: cashSalesMinor,
    cash_refunds_minor: cashRefundsMinor,
    pay_ins_minor: payInsMinor,
    pay_outs_minor: payOutsMinor,
    expected_cash_minor: expectedCashMinor,
  };
}

export async function getCurrentCashDrawerShift(restaurantId: string) {
  const shift = await prisma.cashDrawerShift.findFirst({
    where: { restaurant_id: restaurantId, status: CashDrawerShiftStatus.OPEN },
    include: {
      opened_by_staff: { select: { id: true, full_name: true } },
      movements: { orderBy: { created_at: 'desc' } },
    },
  });

  if (!shift) {
    return { shift: null, summary: null };
  }

  const summary = await computeDrawerSummary(shift);
  return { shift, summary };
}

export async function openCashDrawerShift(
  restaurantId: string,
  staffId: string,
  openingFloatMinor: number
) {
  const existing = await prisma.cashDrawerShift.findFirst({
    where: { restaurant_id: restaurantId, status: CashDrawerShiftStatus.OPEN },
  });

  if (existing) {
    throw new AppError(
      409,
      'DRAWER_ALREADY_OPEN',
      'A cash drawer shift is already open. Close it before opening a new one.'
    );
  }

  const shift = await prisma.cashDrawerShift.create({
    data: {
      restaurant_id: restaurantId,
      opened_by_staff_id: staffId,
      opening_float_minor: openingFloatMinor,
      status: CashDrawerShiftStatus.OPEN,
    },
    include: {
      opened_by_staff: { select: { id: true, full_name: true } },
    },
  });

  return { shift };
}

export async function recordCashDrawerMovement(
  restaurantId: string,
  staffId: string,
  input: {
    movement_type: CashDrawerMovementType;
    amount_minor: number;
    reason: string;
  }
) {
  const openShift = await prisma.cashDrawerShift.findFirst({
    where: { restaurant_id: restaurantId, status: CashDrawerShiftStatus.OPEN },
  });

  if (!openShift) {
    throw new AppError(
      409,
      'NO_OPEN_DRAWER',
      'Open a cash drawer shift before recording pay-in or pay-out movements.'
    );
  }

  const movement = await prisma.cashDrawerMovement.create({
    data: {
      shift_id: openShift.id,
      movement_type: input.movement_type,
      amount_minor: input.amount_minor,
      reason: input.reason,
      recorded_by_staff_id: staffId,
    },
  });

  return { movement };
}

export async function closeCashDrawerShift(
  restaurantId: string,
  staffId: string,
  actualCountedCashMinor: number
) {
  const openShift = await prisma.cashDrawerShift.findFirst({
    where: { restaurant_id: restaurantId, status: CashDrawerShiftStatus.OPEN },
    include: { movements: true },
  });

  if (!openShift) {
    throw new AppError(
      404,
      ApiErrorCode.NOT_FOUND,
      'No open cash drawer shift found to close.'
    );
  }

  const summary = await computeDrawerSummary(openShift);
  const varianceMinor = actualCountedCashMinor - summary.expected_cash_minor;

  const closedShift = await prisma.cashDrawerShift.update({
    where: { id: openShift.id },
    data: {
      closed_by_staff_id: staffId,
      closed_at: new Date(),
      expected_cash_minor: summary.expected_cash_minor,
      actual_counted_cash_minor: actualCountedCashMinor,
      variance_minor: varianceMinor,
      status: CashDrawerShiftStatus.CLOSED,
    },
    include: {
      opened_by_staff: { select: { id: true, full_name: true } },
      closed_by_staff: { select: { id: true, full_name: true } },
      movements: { orderBy: { created_at: 'asc' } },
    },
  });

  return { shift: closedShift, summary };
}
