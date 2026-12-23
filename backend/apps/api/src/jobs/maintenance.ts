import { OrderStatus, OrderType, PaymentStatus, TableSessionStatus } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { realtimeBus } from '../utils/realtime.js';

const MAINTENANCE_INTERVAL_MS = 60 * 1000; // Every 60 seconds
const PAYMENT_LOCK_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Periodic maintenance tasks:
 * 1. Auto-unlock PAYMENT_IN_PROGRESS table sessions abandoned > 15 minutes with no captured payment.
 * 2. Auto-cancel expired unpaid takeaway orders (expires_at < now).
 */
export async function runMaintenanceCycle(): Promise<void> {
  const now = new Date();
  const paymentLockCutoff = new Date(now.getTime() - PAYMENT_LOCK_TIMEOUT_MS);

  // 1. Unlock abandoned PAYMENT_IN_PROGRESS sessions
  const stuckSessions = await prisma.tableSession.findMany({
    where: {
      status: TableSessionStatus.PAYMENT_IN_PROGRESS,
      payments: {
        none: { status: PaymentStatus.CAPTURED },
      },
      orders: {
        none: { created_at: { gt: paymentLockCutoff } },
      },
    },
    select: {
      id: true,
      restaurant_id: true,
      payments: {
        where: { status: PaymentStatus.PENDING },
        select: { created_at: true },
        orderBy: { created_at: 'desc' },
        take: 1,
      },
    },
  });

  for (const sess of stuckSessions) {
    const latestPendingAt = sess.payments[0]?.created_at;
    if (latestPendingAt && latestPendingAt > paymentLockCutoff) {
      continue;
    }

    await prisma.$transaction(async (tx) => {
      await tx.payment.updateMany({
        where: {
          table_session_id: sess.id,
          status: PaymentStatus.PENDING,
        },
        data: { status: PaymentStatus.FAILED },
      });

      await tx.tableSession.updateMany({
        where: {
          id: sess.id,
          status: TableSessionStatus.PAYMENT_IN_PROGRESS,
        },
        data: { status: TableSessionStatus.OPEN },
      });
    });

    realtimeBus.publish('session:updated', {
      restaurantId: sess.restaurant_id,
      tableSessionId: sess.id,
    });
  }

  // 2. Cancel expired unpaid takeaway orders
  await prisma.order.updateMany({
    where: {
      order_type: OrderType.TAKEAWAY,
      status: {
        in: [OrderStatus.AWAITING_PAYMENT, OrderStatus.AWAITING_COUNTER_PAYMENT],
      },
      expires_at: { lt: now },
    },
    data: {
      status: OrderStatus.CANCELLED,
      cancel_reason: 'Payment window expired',
      cancelled_by_actor: 'SYSTEM',
    },
  });
}

export function startMaintenanceJobs(): () => void {
  const timer = setInterval(() => {
    void runMaintenanceCycle().catch((err) => {
      console.error('[MaintenanceJob] Cycle error:', err);
    });
  }, MAINTENANCE_INTERVAL_MS);

  // Do not prevent Node process from exiting cleanly
  timer.unref();

  return () => {
    clearInterval(timer);
  };
}
