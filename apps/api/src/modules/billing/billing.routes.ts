import {
  applySessionDiscountSchema,
  auditActionReasonSchema,
  invoiceFeedbackSchema,
  issueRefundSchema,
  recordPaymentSchema,
} from '@food-platform/shared';
import { Router } from 'express';
import { z } from 'zod';
import {
  requireGuestOrStaff,
  requireManagerOverride,
  requireWaiterOrAbove,
} from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import {
  applySessionDiscount,
  cancelSessionPayment,
  handlePaymentWebhook,
  issueInvoiceRefund,
  recordSessionPayment,
  startSessionPayment,
  submitInvoiceFeedback,
  voidOrderItem,
  writeOffTableSession,
} from './billing.service.js';

const startPaymentSchema = z.object({
  payment_mode: z.enum(['ONLINE', 'COUNTER']).default('COUNTER'),
});

export const billingRouter = Router();

billingRouter.post(
  '/sessions/:id/start-payment',
  requireGuestOrStaff,
  asyncHandler(async (req, res) => {
    const { payment_mode } = startPaymentSchema.parse(req.body ?? {});
    const data = await startSessionPayment(
      String(req.params.id),
      {
        staff: req.staff
          ? { id: req.staff.id, restaurant_id: req.staff.restaurant_id }
          : undefined,
        guestSession: req.guestSession,
      },
      payment_mode
    );
    res.status(200).json(data);
  })
);

billingRouter.post(
  '/sessions/:id/cancel-payment',
  requireGuestOrStaff,
  asyncHandler(async (req, res) => {
    const data = await cancelSessionPayment(String(req.params.id), {
      staff: req.staff
        ? { id: req.staff.id, restaurant_id: req.staff.restaurant_id }
        : undefined,
      guestSession: req.guestSession,
    });
    res.status(200).json(data);
  })
);

billingRouter.post(
  '/sessions/:id/record-payment',
  requireWaiterOrAbove,
  asyncHandler(async (req, res) => {
    const input = recordPaymentSchema.parse(req.body);
    const data = await recordSessionPayment(
      req.staff!.restaurant_id,
      req.staff!.id,
      String(req.params.id),
      input
    );
    res.status(200).json(data);
  })
);

billingRouter.post(
  '/invoices/:id/refund',
  requireWaiterOrAbove,
  requireManagerOverride,
  asyncHandler(async (req, res) => {
    const input = issueRefundSchema.parse(req.body);
    const data = await issueInvoiceRefund(
      req.staff!.restaurant_id,
      req.staff!.id,
      req.overrideManager!.id,
      String(req.params.id),
      input
    );
    res.status(201).json(data);
  })
);

// Staff Manager-PIN Accountability Actions (per-route middleware so unmatched /staff/* routes don't hit override check)
export const staffAuditRouter = Router();

staffAuditRouter.post(
  '/orders/:id/items/:item_id/void',
  requireWaiterOrAbove,
  requireManagerOverride,
  asyncHandler(async (req, res) => {
    const input = auditActionReasonSchema.parse(req.body);
    const data = await voidOrderItem(
      req.staff!.restaurant_id,
      req.staff!.id,
      req.overrideManager!.id,
      String(req.params.id),
      String(req.params.item_id),
      input
    );
    res.status(200).json(data);
  })
);

staffAuditRouter.post(
  '/sessions/:id/discount',
  requireWaiterOrAbove,
  requireManagerOverride,
  asyncHandler(async (req, res) => {
    const input = applySessionDiscountSchema.parse(req.body);
    const data = await applySessionDiscount(
      req.staff!.restaurant_id,
      req.staff!.id,
      req.overrideManager!.id,
      String(req.params.id),
      input
    );
    res.status(200).json(data);
  })
);

staffAuditRouter.post(
  '/sessions/:id/write-off',
  requireWaiterOrAbove,
  requireManagerOverride,
  asyncHandler(async (req, res) => {
    const input = auditActionReasonSchema.parse(req.body);
    const data = await writeOffTableSession(
      req.staff!.restaurant_id,
      req.staff!.id,
      req.overrideManager!.id,
      String(req.params.id),
      input
    );
    res.status(200).json(data);
  })
);

// Public Feedback & Gateway Webhook
export const publicFeedbackRouter = Router();
publicFeedbackRouter.post(
  '/invoices/:id/feedback',
  asyncHandler(async (req, res) => {
    const input = invoiceFeedbackSchema.parse(req.body);
    const data = await submitInvoiceFeedback(String(req.params.id), input);
    res.status(200).json(data);
  })
);

export const webhooksRouter = Router();
webhooksRouter.post(
  '/payments',
  asyncHandler(async (req, res) => {
    const signatureHeader =
      (req.headers['x-razorpay-signature'] as string | undefined) ??
      (req.headers['stripe-signature'] as string | undefined) ??
      (req.headers['x-webhook-signature'] as string | undefined);

    const data = await handlePaymentWebhook(
      req.rawBody,
      signatureHeader,
      req.body ?? {}
    );
    res.status(200).json(data);
  })
);
