import { Router } from 'express';
import { z } from 'zod';
import { requireKitchenOrAbove } from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import {
  getKdsTickets,
  updateKdsOrderItemStatus,
  updateKdsOrderStatus,
} from './kds.service.js';

const updateOrderStatusSchema = z.object({
  status: z.enum(['COOKING', 'READY', 'SERVED_OR_PICKED_UP', 'RECALL']),
});

const updateItemStatusSchema = z.object({
  kitchen_status: z.enum(['QUEUED', 'COOKING', 'READY', 'SERVED']),
});

export const kdsRouter = Router();
kdsRouter.use(requireKitchenOrAbove);

kdsRouter.get(
  '/tickets',
  asyncHandler(async (req, res) => {
    const stationId =
      typeof req.query.station_id === 'string' && req.query.station_id.length > 0
        ? req.query.station_id
        : undefined;
    const data = await getKdsTickets(req.staff!.restaurant_id, stationId);
    res.status(200).json(data);
  })
);

kdsRouter.patch(
  '/orders/:id/status',
  asyncHandler(async (req, res) => {
    const { status } = updateOrderStatusSchema.parse(req.body);
    const result = await updateKdsOrderStatus(
      req.staff!.restaurant_id,
      String(req.params.id),
      status
    );
    res.status(200).json(result);
  })
);

kdsRouter.patch(
  '/order-items/:id/status',
  asyncHandler(async (req, res) => {
    const { kitchen_status } = updateItemStatusSchema.parse(req.body);
    const result = await updateKdsOrderItemStatus(
      req.staff!.restaurant_id,
      String(req.params.id),
      kitchen_status
    );
    res.status(200).json(result);
  })
);
