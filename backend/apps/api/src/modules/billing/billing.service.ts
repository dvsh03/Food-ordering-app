import crypto from 'node:crypto';
import {
  ApiErrorCode,
  type ApplySessionDiscountInput,
  type AuditActionReasonInput,
  calculateDiscountMinor,
  type InvoiceFeedbackInput,
  type IssueRefundInput,
  type RecordPaymentInput,
} from '@food-platform/shared';
import {
  AuditActorType,
  AuditActionType,
  AuditEntityType,
  AuditReasonCode,
  DiscountType,
  InvoiceDocType,
  OrderItemKitchenStatus,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  TableSessionStatus,
} from '@prisma/client';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';
import { nextSequentialDocumentNumber } from '../../utils/invoice-sequence.js';
import {
  computeGroupedTaxBreakdown,
  recomputeTableSessionTotals,
} from '../../utils/order-pricing.js';
import { realtimeBus } from '../../utils/realtime.js';
import {
  broadcastStockChanges,
  deductCountableStockInTx,
} from '../../utils/stock-deduction.js';
import type { SessionCallerContext } from '../sessions/sessions.service.js';

function assertCallerCanAccessSession(
  session: { restaurant_id: string },
  sessionId: string,
  caller: SessionCallerContext
) {
  if (caller.guestSession && caller.guestSession.table_session_id !== sessionId) {
    throw new AppError(
      403,
      ApiErrorCode.FORBIDDEN,
      'You are not authorized to manage payments for this table.'
    );
  }
  if (caller.staff && session.restaurant_id !== caller.staff.restaurant_id) {
    throw new AppError(403, ApiErrorCode.FORBIDDEN, 'Access denied.');
  }
}

export async function startSessionPayment(
  sessionId: string,
  caller: SessionCallerContext,
  paymentMode: 'ONLINE' | 'COUNTER' = 'COUNTER'
) {
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM table_sessions WHERE id = ${sessionId} FOR UPDATE
    `;

    const session = await tx.tableSession.findUnique({
      where: { id: sessionId },
      include: {
        restaurant: { select: { id: true, currency_code: true } },
      },
    });

    if (!session) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Table session not found.');
    }

    assertCallerCanAccessSession(session, sessionId, caller);

    if (
      session.status === TableSessionStatus.PAID_CLOSED ||
      session.status === TableSessionStatus.REJECTED_CLOSED ||
      session.status === TableSessionStatus.WRITE_OFF_CLOSED
    ) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        'This table session is already closed.'
      );
    }

    if (session.status === TableSessionStatus.PENDING_OPEN) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        'Table session has not been approved yet.'
      );
    }

    const recomputed = await recomputeTableSessionTotals(tx, sessionId);
    const remainingMinor = Math.max(
      0,
      recomputed.session.final_total_minor - recomputed.session.paid_total_minor
    );

    if (remainingMinor <= 0) {
      throw new AppError(
        409,
        ApiErrorCode.VALIDATION_ERROR,
        'No unpaid balance remains on this table.'
      );
    }

    // Lock table session if currently OPEN (if already PAYMENT_IN_PROGRESS, return active lock cleanly)
    const lockedSession =
      recomputed.session.status === TableSessionStatus.OPEN
        ? await tx.tableSession.update({
            where: { id: sessionId },
            data: { status: TableSessionStatus.PAYMENT_IN_PROGRESS },
          })
        : recomputed.session;

    let gatewayOrder: {
      payment_id: string;
      gateway_order_id: string;
      amount_minor: number;
      currency_code: string;
    } | null = null;

    if (paymentMode === 'ONLINE') {
      const existingPending = await tx.payment.findFirst({
        where: {
          table_session_id: sessionId,
          status: PaymentStatus.PENDING,
          gateway_order_id: { not: null },
        },
        orderBy: { created_at: 'desc' },
      });

      if (existingPending && existingPending.amount_minor === remainingMinor) {
        gatewayOrder = {
          payment_id: existingPending.id,
          gateway_order_id: existingPending.gateway_order_id!,
          amount_minor: existingPending.amount_minor,
          currency_code: session.restaurant.currency_code,
        };
      } else {
        const gwOrderId = `order_test_${crypto.randomBytes(8).toString('hex')}`;
        const pendingPayment = await tx.payment.create({
          data: {
            restaurant_id: session.restaurant_id,
            table_session_id: sessionId,
            method: PaymentMethod.UPI_ONLINE,
            amount_minor: remainingMinor,
            status: PaymentStatus.PENDING,
            gateway_order_id: gwOrderId,
          },
        });
        gatewayOrder = {
          payment_id: pendingPayment.id,
          gateway_order_id: gwOrderId,
          amount_minor: remainingMinor,
          currency_code: session.restaurant.currency_code,
        };
      }
    }

    return {
      session: lockedSession,
      remaining_balance_minor: remainingMinor,
      tax_breakdown: recomputed.tax_breakdown,
      gateway_order: gatewayOrder,
    };
  });

  realtimeBus.publish('session:updated', {
    restaurantId: result.session.restaurant_id,
    tableSessionId: sessionId,
  });

  return result;
}

export async function cancelSessionPayment(
  sessionId: string,
  caller: SessionCallerContext
) {
  const updated = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM table_sessions WHERE id = ${sessionId} FOR UPDATE
    `;

    const session = await tx.tableSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Table session not found.');
    }

    assertCallerCanAccessSession(session, sessionId, caller);

    if (session.status !== TableSessionStatus.PAYMENT_IN_PROGRESS) {
      return session;
    }

    await tx.payment.updateMany({
      where: {
        table_session_id: sessionId,
        status: PaymentStatus.PENDING,
      },
      data: { status: PaymentStatus.FAILED },
    });

    return tx.tableSession.update({
      where: { id: sessionId },
      data: { status: TableSessionStatus.OPEN },
    });
  });

  realtimeBus.publish('session:updated', {
    restaurantId: updated.restaurant_id,
    tableSessionId: sessionId,
  });

  return { session: updated };
}

export async function recordSessionPayment(
  restaurantId: string,
  staffId: string,
  sessionId: string,
  input: RecordPaymentInput
) {
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM table_sessions WHERE id = ${sessionId} FOR UPDATE
    `;

    const session = await tx.tableSession.findFirst({
      where: { id: sessionId, restaurant_id: restaurantId },
      include: {
        restaurant: { select: { fy_start_month: true } },
      },
    });

    if (!session) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Table session not found.');
    }

    if (
      session.status !== TableSessionStatus.OPEN &&
      session.status !== TableSessionStatus.PAYMENT_IN_PROGRESS
    ) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        `Cannot record payment when session is ${session.status}.`
      );
    }

    const recomputed = await recomputeTableSessionTotals(tx, sessionId);
    const now = new Date();
    const addedMinor = input.payments.reduce((s, p) => s + p.amount_minor, 0);

    for (const p of input.payments) {
      await tx.payment.create({
        data: {
          restaurant_id: restaurantId,
          table_session_id: sessionId,
          method: p.method as PaymentMethod,
          amount_minor: p.amount_minor,
          status: PaymentStatus.CAPTURED,
          recorded_by_staff_id: staffId,
          paid_at: now,
        },
      });
    }

    const newPaidTotal = recomputed.session.paid_total_minor + addedMinor;
    const isFullyPaid = newPaidTotal >= recomputed.session.final_total_minor;

    if (!isFullyPaid) {
      const updatedSession = await tx.tableSession.update({
        where: { id: sessionId },
        data: { paid_total_minor: newPaidTotal },
      });

      return {
        closed: false,
        session_status: updatedSession.status,
        table_reset_to: null as string | null,
        paid_total_minor: newPaidTotal,
        remaining_balance_minor:
          recomputed.session.final_total_minor - newPaidTotal,
        invoice: null,
      };
    }

    // Fully paid: generate gap-free sequential Tax Invoice & auto-close session
    const invoiceNumber = await nextSequentialDocumentNumber(
      tx,
      restaurantId,
      session.restaurant.fy_start_month,
      InvoiceDocType.INVOICE
    );

    const invoice = await tx.invoice.create({
      data: {
        restaurant_id: restaurantId,
        invoice_number: invoiceNumber,
        table_session_id: sessionId,
        subtotal_minor: recomputed.subtotal_excl_tax_minor,
        discount_minor: recomputed.session.discount_minor,
        tax_breakdown_json:
          recomputed.tax_breakdown as unknown as Prisma.InputJsonValue,
        grand_total_minor: recomputed.session.final_total_minor,
        customer_contact_for_receipt:
          input.customer_contact_for_receipt ?? null,
        issued_by_staff_id: staffId,
        issued_at: now,
      },
    });

    await tx.payment.updateMany({
      where: {
        table_session_id: sessionId,
        status: PaymentStatus.CAPTURED,
        invoice_id: null,
      },
      data: { invoice_id: invoice.id },
    });

    await tx.tableSession.update({
      where: { id: sessionId },
      data: {
        status: TableSessionStatus.PAID_CLOSED,
        paid_total_minor: newPaidTotal,
        closed_at: now,
        join_code_plain: null,
        join_code_hash: null,
      },
    });

    return {
      closed: true,
      session_status: TableSessionStatus.PAID_CLOSED,
      table_reset_to: 'EMPTY',
      paid_total_minor: newPaidTotal,
      remaining_balance_minor: 0,
      invoice: {
        id: invoice.id,
        invoice_number: invoice.invoice_number,
        subtotal_minor: invoice.subtotal_minor,
        discount_minor: invoice.discount_minor,
        tax_breakdown: recomputed.tax_breakdown,
        grand_total_minor: invoice.grand_total_minor,
        paid_total_minor: newPaidTotal,
        issued_at: invoice.issued_at,
      },
    };
  });

  if (result.closed) {
    realtimeBus.publish('session:closed', {
      restaurantId,
      tableSessionId: sessionId,
    });
  } else {
    realtimeBus.publish('session:updated', {
      restaurantId,
      tableSessionId: sessionId,
    });
  }

  return result;
}

export async function voidOrderItem(
  restaurantId: string,
  staffId: string,
  managerId: string,
  orderId: string,
  orderItemId: string,
  input: AuditActionReasonInput
) {
  const result = await prisma.$transaction(async (tx) => {
    const item = await tx.orderItem.findFirst({
      where: {
        id: orderItemId,
        order_id: orderId,
        order: { restaurant_id: restaurantId },
      },
      include: { order: { include: { table_session: true } } },
    });

    if (!item) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Order item not found.');
    }

    if (item.kitchen_status === OrderItemKitchenStatus.VOIDED) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        'Order item is already voided.'
      );
    }

    if (
      item.order.table_session &&
      (item.order.table_session.status === TableSessionStatus.PAID_CLOSED ||
        item.order.table_session.status === TableSessionStatus.WRITE_OFF_CLOSED)
    ) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        'Cannot void items on a finalized closed bill. Use Credit Note / Refund instead.'
      );
    }

    const voidedItem = await tx.orderItem.update({
      where: { id: item.id },
      data: {
        kitchen_status: OrderItemKitchenStatus.VOIDED,
        void_reason: input.reason_note
          ? `${input.reason_code}: ${input.reason_note}`
          : input.reason_code,
        voided_by_staff_id: managerId,
      },
    });

    await tx.auditLog.create({
      data: {
        restaurant_id: restaurantId,
        actor_type: AuditActorType.STAFF,
        actor_staff_id: staffId,
        approver_manager_id: managerId,
        entity_type: AuditEntityType.ORDER_ITEM,
        entity_id: item.id,
        action_type: AuditActionType.POST_KOT_VOID,
        reason_code: input.reason_code as AuditReasonCode,
        reason_note: input.reason_note ?? null,
        monetary_impact_minor: item.line_total_minor,
        metadata_json: {
          order_id: item.order_id,
          item_name: item.item_name_snapshot,
          quantity: item.quantity,
        },
      },
    });

    // If every item on the order is now voided, mark the order CANCELLED
    const remainingActiveItems = await tx.orderItem.count({
      where: {
        order_id: item.order_id,
        kitchen_status: { not: OrderItemKitchenStatus.VOIDED },
      },
    });

    if (remainingActiveItems === 0) {
      await tx.order.update({
        where: { id: item.order_id },
        data: {
          status: OrderStatus.CANCELLED,
          cancel_reason: 'All items voided',
          cancelled_by_actor: 'MANAGER',
        },
      });
    }

    if (item.order.table_session_id) {
      await recomputeTableSessionTotals(tx, item.order.table_session_id);
    }

    return { item: voidedItem, order: item.order };
  });

  realtimeBus.publish('kds:item_updated', {
    restaurantId,
    orderId: result.order.id,
    tableSessionId: result.order.table_session_id,
  });

  if (result.order.table_session_id) {
    realtimeBus.publish('session:updated', {
      restaurantId,
      tableSessionId: result.order.table_session_id,
    });
  }

  return { item: result.item };
}

export async function applySessionDiscount(
  restaurantId: string,
  staffId: string,
  managerId: string,
  sessionId: string,
  input: ApplySessionDiscountInput
) {
  const result = await prisma.$transaction(async (tx) => {
    const session = await tx.tableSession.findFirst({
      where: { id: sessionId, restaurant_id: restaurantId },
    });

    if (!session) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Table session not found.');
    }

    if (
      session.status !== TableSessionStatus.OPEN &&
      session.status !== TableSessionStatus.PAYMENT_IN_PROGRESS
    ) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        'Discounts can only be applied to OPEN or PAYMENT_IN_PROGRESS sessions.'
      );
    }

    const discountMinor = calculateDiscountMinor(
      session.subtotal_minor,
      input.discount_type,
      input.discount_value
    );

    await tx.tableSession.update({
      where: { id: sessionId },
      data: {
        discount_type: input.discount_type as DiscountType,
        discount_minor: discountMinor,
        discount_reason: input.reason_note ?? input.reason_code,
      },
    });

    const recomputed = await recomputeTableSessionTotals(tx, sessionId);

    await tx.auditLog.create({
      data: {
        restaurant_id: restaurantId,
        actor_type: AuditActorType.STAFF,
        actor_staff_id: staffId,
        approver_manager_id: managerId,
        entity_type: AuditEntityType.TABLE_SESSION,
        entity_id: sessionId,
        action_type: AuditActionType.DISCOUNT_APPLIED,
        reason_code: input.reason_code as AuditReasonCode,
        reason_note: input.reason_note ?? null,
        monetary_impact_minor: discountMinor,
        metadata_json: {
          discount_type: input.discount_type,
          discount_value: input.discount_value,
        },
      },
    });

    return recomputed;
  });

  realtimeBus.publish('session:updated', {
    restaurantId,
    tableSessionId: sessionId,
  });

  return result;
}

export async function writeOffTableSession(
  restaurantId: string,
  staffId: string,
  managerId: string,
  sessionId: string,
  input: AuditActionReasonInput
) {
  const closedSession = await prisma.$transaction(async (tx) => {
    const session = await tx.tableSession.findFirst({
      where: { id: sessionId, restaurant_id: restaurantId },
    });
    if (!session) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Table session not found.');
    }

    if (
      session.status !== TableSessionStatus.OPEN &&
      session.status !== TableSessionStatus.PAYMENT_IN_PROGRESS
    ) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        `Cannot write off session in status ${session.status}.`
      );
    }

    const unpaidBalance = Math.max(
      0,
      session.final_total_minor - session.paid_total_minor
    );

    const updated = await tx.tableSession.update({
      where: { id: sessionId },
      data: {
        status: TableSessionStatus.WRITE_OFF_CLOSED,
        closed_at: new Date(),
        join_code_plain: null,
        join_code_hash: null,
      },
    });

    await tx.auditLog.create({
      data: {
        restaurant_id: restaurantId,
        actor_type: AuditActorType.STAFF,
        actor_staff_id: staffId,
        approver_manager_id: managerId,
        entity_type: AuditEntityType.TABLE_SESSION,
        entity_id: sessionId,
        action_type: AuditActionType.TABLE_WRITE_OFF,
        reason_code: input.reason_code as AuditReasonCode,
        reason_note: input.reason_note ?? null,
        monetary_impact_minor: unpaidBalance,
      },
    });

    return updated;
  });

  realtimeBus.publish('session:closed', {
    restaurantId,
    tableSessionId: sessionId,
  });

  return { session: closedSession };
}

export async function issueInvoiceRefund(
  restaurantId: string,
  staffId: string,
  managerId: string,
  invoiceId: string,
  input: IssueRefundInput
) {
  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findFirst({
      where: { id: invoiceId, restaurant_id: restaurantId },
      include: {
        restaurant: { select: { fy_start_month: true } },
        credit_notes: true,
      },
    });

    if (!invoice) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Invoice not found.');
    }

    const previouslyRefunded = invoice.credit_notes.reduce(
      (sum, cn) => sum + cn.refund_amount_minor,
      0
    );
    const maxRefundable = invoice.grand_total_minor - previouslyRefunded;

    if (input.refund_amount_minor > maxRefundable) {
      throw new AppError(
        400,
        ApiErrorCode.VALIDATION_ERROR,
        `Refund amount exceeds remaining refundable balance (${maxRefundable} minor units).`
      );
    }

    const taxTotalOnInvoice = Math.max(
      0,
      invoice.grand_total_minor - invoice.subtotal_minor
    );
    const proportionalTaxReversed =
      invoice.grand_total_minor > 0
        ? Math.round(
            (taxTotalOnInvoice * input.refund_amount_minor) /
              invoice.grand_total_minor
          )
        : 0;

    const creditNoteNumber = await nextSequentialDocumentNumber(
      tx,
      restaurantId,
      invoice.restaurant.fy_start_month,
      InvoiceDocType.CREDIT_NOTE
    );

    const creditNote = await tx.creditNote.create({
      data: {
        restaurant_id: restaurantId,
        credit_note_number: creditNoteNumber,
        original_invoice_id: invoice.id,
        refund_amount_minor: input.refund_amount_minor,
        tax_reversed_minor: proportionalTaxReversed,
        refund_method: input.refund_method,
        reason: input.reason,
        approved_by_manager_id: managerId,
      },
    });

    await tx.auditLog.create({
      data: {
        restaurant_id: restaurantId,
        actor_type: AuditActorType.STAFF,
        actor_staff_id: staffId,
        approver_manager_id: managerId,
        entity_type: AuditEntityType.INVOICE,
        entity_id: invoice.id,
        action_type: AuditActionType.REFUND_ISSUED,
        reason_code: AuditReasonCode.OTHER,
        reason_note: input.reason,
        monetary_impact_minor: input.refund_amount_minor,
        metadata_json: {
          credit_note_number: creditNoteNumber,
          refund_method: input.refund_method,
        },
      },
    });

    return { credit_note: creditNote };
  });
}

export async function submitInvoiceFeedback(
  invoiceId: string,
  input: InvoiceFeedbackInput
) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: { id: true, restaurant_id: true },
  });

  if (!invoice) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Invoice not found.');
  }

  return prisma.$transaction(async (tx) => {
    if (input.customer_contact_for_receipt !== undefined) {
      await tx.invoice.update({
        where: { id: invoiceId },
        data: {
          customer_contact_for_receipt: input.customer_contact_for_receipt,
        },
      });
    }

    const rating = await tx.mealRating.upsert({
      where: { invoice_id: invoiceId },
      create: {
        restaurant_id: invoice.restaurant_id,
        invoice_id: invoiceId,
        stars: input.stars,
        comment: input.comment ?? null,
      },
      update: {
        stars: input.stars,
        comment: input.comment ?? null,
      },
    });

    return { rating };
  });
}

export async function handlePaymentWebhook(
  rawBody: Buffer | undefined,
  signatureHeader: string | undefined,
  body: {
    event?: string;
    gateway_order_id?: string;
    gateway_payment_id?: string;
    method?: PaymentMethod;
  }
) {
  if (env.PAYMENT_WEBHOOK_SECRET) {
    if (!rawBody || !signatureHeader) {
      throw new AppError(
        401,
        ApiErrorCode.UNAUTHORIZED,
        'Missing payment webhook signature.'
      );
    }
    const expected = crypto
      .createHmac('sha256', env.PAYMENT_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    if (
      signatureHeader.length !== expected.length ||
      !crypto.timingSafeEqual(
        Buffer.from(signatureHeader),
        Buffer.from(expected)
      )
    ) {
      throw new AppError(
        401,
        ApiErrorCode.UNAUTHORIZED,
        'Invalid payment webhook signature.'
      );
    }
  }

  if (!body.gateway_order_id || !body.gateway_payment_id) {
    throw new AppError(
      400,
      ApiErrorCode.VALIDATION_ERROR,
      'gateway_order_id and gateway_payment_id are required.'
    );
  }

  let stockChanges: Array<{
    menuItemId: string;
    isInStock: boolean;
    stockCount: number | null;
  }> = [];

  const outcome = await prisma.$transaction(async (tx) => {
    const alreadyProcessed = await tx.payment.findFirst({
      where: { gateway_payment_id: body.gateway_payment_id },
    });
    if (alreadyProcessed) {
      return { idempotent: true as const, restaurantId: alreadyProcessed.restaurant_id };
    }

    const pending = await tx.payment.findFirst({
      where: { gateway_order_id: body.gateway_order_id },
      orderBy: { created_at: 'desc' },
    });
    if (!pending) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Payment order not found.');
    }

    const now = new Date();
    await tx.payment.update({
      where: { id: pending.id },
      data: {
        status: PaymentStatus.CAPTURED,
        gateway_payment_id: body.gateway_payment_id,
        method: body.method ?? pending.method,
        paid_at: now,
      },
    });

    if (pending.table_session_id) {
      await tx.$queryRaw`
        SELECT id FROM table_sessions WHERE id = ${pending.table_session_id} FOR UPDATE
      `;
      const session = await tx.tableSession.findUniqueOrThrow({
        where: { id: pending.table_session_id },
        include: { restaurant: { select: { fy_start_month: true } } },
      });

      // Guard against delayed webhook arriving after cash settlement / write-off
      if (
        session.status === TableSessionStatus.PAID_CLOSED ||
        session.status === TableSessionStatus.WRITE_OFF_CLOSED ||
        session.status === TableSessionStatus.REJECTED_CLOSED
      ) {
        console.warn(
          `[Webhook] Delayed payment ${body.gateway_payment_id} received for already closed session ${session.id}`
        );
        return {
          idempotent: true as const,
          restaurantId: session.restaurant_id,
        };
      }

      const recomputed = await recomputeTableSessionTotals(tx, session.id);
      const newPaidTotal = session.paid_total_minor + pending.amount_minor;

      if (newPaidTotal >= recomputed.session.final_total_minor) {
        const invoiceNumber = await nextSequentialDocumentNumber(
          tx,
          session.restaurant_id,
          session.restaurant.fy_start_month,
          InvoiceDocType.INVOICE
        );
        const invoice = await tx.invoice.create({
          data: {
            restaurant_id: session.restaurant_id,
            invoice_number: invoiceNumber,
            table_session_id: session.id,
            subtotal_minor: recomputed.subtotal_excl_tax_minor,
            discount_minor: recomputed.session.discount_minor,
            tax_breakdown_json:
              recomputed.tax_breakdown as unknown as Prisma.InputJsonValue,
            grand_total_minor: recomputed.session.final_total_minor,
            issued_at: now,
          },
        });
        await tx.payment.updateMany({
          where: {
            table_session_id: session.id,
            status: PaymentStatus.CAPTURED,
            invoice_id: null,
          },
          data: { invoice_id: invoice.id },
        });
        await tx.tableSession.update({
          where: { id: session.id },
          data: {
            status: TableSessionStatus.PAID_CLOSED,
            paid_total_minor: newPaidTotal,
            closed_at: now,
            join_code_plain: null,
            join_code_hash: null,
          },
        });

        return {
          idempotent: false as const,
          restaurantId: session.restaurant_id,
          closedSessionId: session.id,
          updatedSessionId: null as string | null,
          kdsOrderId: null as string | null,
        };
      }

      // Partial online payment recorded: keep session OPEN/PAYMENT_IN_PROGRESS with updated paid_total_minor
      await tx.tableSession.update({
        where: { id: session.id },
        data: { paid_total_minor: newPaidTotal },
      });

      return {
        idempotent: false as const,
        restaurantId: session.restaurant_id,
        closedSessionId: null as string | null,
        updatedSessionId: session.id,
        kdsOrderId: null as string | null,
      };
    }

    if (pending.takeaway_order_id) {
      const order = await tx.order.findUniqueOrThrow({
        where: { id: pending.takeaway_order_id },
        include: {
          items: true,
          restaurant: {
            include: {
              tax_slabs: {
                where: { is_active: true },
                include: { components: true },
              },
            },
          },
        },
      });

      stockChanges = await deductCountableStockInTx(
        tx,
        order.restaurant_id,
        order.items.map((i) => ({
          menuItemId: i.menu_item_id,
          quantity: i.quantity,
        }))
      );

      const taxCalc = computeGroupedTaxBreakdown(
        order.items,
        order.restaurant.tax_slabs,
        order.restaurant.tax_inclusive_pricing
      );

      const invoiceNumber = await nextSequentialDocumentNumber(
        tx,
        order.restaurant_id,
        order.restaurant.fy_start_month,
        InvoiceDocType.INVOICE
      );
      const invoice = await tx.invoice.create({
        data: {
          restaurant_id: order.restaurant_id,
          invoice_number: invoiceNumber,
          takeaway_order_id: order.id,
          subtotal_minor: taxCalc.subtotalExclTaxMinor,
          discount_minor: 0,
          tax_breakdown_json:
            taxCalc.taxBreakdown as unknown as Prisma.InputJsonValue,
          grand_total_minor: order.grand_total_minor,
          issued_at: now,
        },
      });

      await tx.payment.update({
        where: { id: pending.id },
        data: { invoice_id: invoice.id },
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.SENT_TO_KITCHEN,
          sent_to_kitchen_at: now,
        },
      });

      return {
        idempotent: false as const,
        restaurantId: order.restaurant_id,
        closedSessionId: null as string | null,
        updatedSessionId: null as string | null,
        kdsOrderId: order.id,
      };
    }

    return {
      idempotent: false as const,
      restaurantId: pending.restaurant_id,
      closedSessionId: null as string | null,
      updatedSessionId: null as string | null,
      kdsOrderId: null as string | null,
    };
  });

  if (!outcome.idempotent) {
    broadcastStockChanges(outcome.restaurantId, stockChanges);
    if (outcome.closedSessionId) {
      realtimeBus.publish('session:closed', {
        restaurantId: outcome.restaurantId,
        tableSessionId: outcome.closedSessionId,
      });
    } else if (outcome.updatedSessionId) {
      realtimeBus.publish('session:updated', {
        restaurantId: outcome.restaurantId,
        tableSessionId: outcome.updatedSessionId,
      });
    }
    if (outcome.kdsOrderId) {
      realtimeBus.publish('kds:ticket_created', {
        restaurantId: outcome.restaurantId,
        orderId: outcome.kdsOrderId,
        orderType: OrderType.TAKEAWAY,
      });
    }
  }

  return { ok: true, idempotent: outcome.idempotent };
}
