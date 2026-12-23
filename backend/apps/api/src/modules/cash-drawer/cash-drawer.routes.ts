import { CashDrawerMovementType } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { requireWaiterOrAbove } from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import {
  closeCashDrawerShift,
  getCurrentCashDrawerShift,
  openCashDrawerShift,
  recordCashDrawerMovement,
} from './cash-drawer.service.js';

const openDrawerSchema = z.object({
  opening_float_minor: z.number().int().min(0),
});

const movementSchema = z.object({
  movement_type: z.enum([
    CashDrawerMovementType.PAY_IN,
    CashDrawerMovementType.PETTY_CASH_PAY_OUT,
  ]),
  amount_minor: z.number().int().positive(),
  reason: z.string().trim().min(2).max(240),
});

const closeDrawerSchema = z.object({
  actual_counted_cash_minor: z.number().int().min(0),
});

export const cashDrawerRouter = Router();
cashDrawerRouter.use(requireWaiterOrAbove);

cashDrawerRouter.get(
  '/current',
  asyncHandler(async (req, res) => {
    const data = await getCurrentCashDrawerShift(req.staff!.restaurant_id);
    res.status(200).json(data);
  })
);

cashDrawerRouter.post(
  '/open',
  asyncHandler(async (req, res) => {
    const { opening_float_minor } = openDrawerSchema.parse(req.body);
    const data = await openCashDrawerShift(
      req.staff!.restaurant_id,
      req.staff!.id,
      opening_float_minor
    );
    res.status(201).json(data);
  })
);

cashDrawerRouter.post(
  '/movement',
  asyncHandler(async (req, res) => {
    const input = movementSchema.parse(req.body);
    const data = await recordCashDrawerMovement(
      req.staff!.restaurant_id,
      req.staff!.id,
      input
    );
    res.status(201).json(data);
  })
);

cashDrawerRouter.post(
  '/close',
  asyncHandler(async (req, res) => {
    const { actual_counted_cash_minor } = closeDrawerSchema.parse(req.body);
    const data = await closeCashDrawerShift(
      req.staff!.restaurant_id,
      req.staff!.id,
      actual_counted_cash_minor
    );
    res.status(200).json(data);
  })
);
