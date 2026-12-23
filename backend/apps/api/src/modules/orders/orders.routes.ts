import { createOrderSchema } from '@food-platform/shared';
import { PaymentMethod } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import {
  optionalStaffAuth,
  requireManagerOverride,
  requireWaiterOrAbove,
} from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import {
  approveWaitingOrder,
  cancelOrderByGuest,
  confirmTakeawayCounterPayment,
  placeOrder,
  rejectWaitingOrder,
  resolveGuestCancelRequest,
} from './orders.service.js';

const guestCancelSchema = z.object({
  device_token: z.string().min(6).max(128),
  reason: z.string().trim().max(240).optional(),
});

const rejectOrderSchema = z.object({
  reason: z.string().trim().max(240).optional(),
  block_device: z.boolean().default(false),
});

const confirmCounterPaymentSchema = z.object({
  method: z
    .enum([
      PaymentMethod.CASH,
      PaymentMethod.CARD_POS_MACHINE,
      PaymentMethod.UPI_COUNTER_QR,
    ])
    .default(PaymentMethod.CASH),
});

const resolveCancelRequestSchema = z.object({
  approve: z.boolean(),
  reason_note: z.string().trim().max(240).optional(),
});

export const ordersRouter = Router();

ordersRouter.post(
  '/',
  optionalStaffAuth,
  asyncHandler(async (req, res) => {
    const input = createOrderSchema.parse(req.body);
    const result = await placeOrder(
      input,
      req.staff
        ? { id: req.staff.id, restaurant_id: req.staff.restaurant_id }
        : undefined
    );
    res.status(201).json(result);
  })
);

ordersRouter.post(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    const { device_token, reason } = guestCancelSchema.parse(req.body);
    const result = await cancelOrderByGuest(
      String(req.params.id),
      device_token,
      reason
    );
    res.status(200).json(result);
  })
);

export const staffOrdersRouter = Router();
staffOrdersRouter.use(requireWaiterOrAbove);

staffOrdersRouter.post(
  '/orders/:id/approve',
  asyncHandler(async (req, res) => {
    const result = await approveWaitingOrder(
      req.staff!.restaurant_id,
      req.staff!.id,
      String(req.params.id)
    );
    res.status(200).json(result);
  })
);

staffOrdersRouter.post(
  '/orders/:id/reject',
  asyncHandler(async (req, res) => {
    const input = rejectOrderSchema.parse(req.body ?? {});
    const result = await rejectWaitingOrder(
      req.staff!.restaurant_id,
      req.staff!.id,
      String(req.params.id),
      input
    );
    res.status(200).json(result);
  })
);

staffOrdersRouter.post(
  '/takeaway/:id/confirm-counter-payment',
  asyncHandler(async (req, res) => {
    const { method } = confirmCounterPaymentSchema.parse(req.body ?? {});
    const result = await confirmTakeawayCounterPayment(
      req.staff!.restaurant_id,
      req.staff!.id,
      String(req.params.id),
      method
    );
    res.status(200).json(result);
  })
);

staffOrdersRouter.post(
  '/orders/:id/cancel-request/resolve',
  requireManagerOverride,
  asyncHandler(async (req, res) => {
    const input = resolveCancelRequestSchema.parse(req.body);
    const result = await resolveGuestCancelRequest(
      req.staff!.restaurant_id,
      req.staff!.id,
      req.overrideManager!.id,
      String(req.params.id),
      input.approve,
      input.reason_note
    );
    res.status(200).json(result);
  })
);
