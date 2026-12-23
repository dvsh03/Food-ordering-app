import { createServiceRequestSchema } from '@food-platform/shared';
import { Router } from 'express';
import { z } from 'zod';
import {
  requireGuestOrStaff,
  requireWaiterOrAbove,
} from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import {
  attendServiceRequest,
  createServiceRequest,
  getPublicTakeawayOrder,
  getSessionHub,
  getStaffFloorOverview,
  mergeTablesIntoSession,
  moveTableSession,
} from './sessions.service.js';

const moveTableSchema = z.object({
  target_table_id: z.string().min(1),
});

const mergeTablesSchema = z.object({
  primary_session_id: z.string().min(1),
  table_ids: z.array(z.string().min(1)).min(1),
});

export const sessionsRouter = Router();

sessionsRouter.get(
  '/:id',
  requireGuestOrStaff,
  asyncHandler(async (req, res) => {
    const data = await getSessionHub(String(req.params.id), {
      staff: req.staff
        ? { id: req.staff.id, restaurant_id: req.staff.restaurant_id }
        : undefined,
      guestSession: req.guestSession,
    });
    res.status(200).json(data);
  })
);

sessionsRouter.post(
  '/:id/service-request',
  requireGuestOrStaff,
  asyncHandler(async (req, res) => {
    const { request_type } = createServiceRequestSchema.parse(req.body);
    const data = await createServiceRequest(
      String(req.params.id),
      {
        staff: req.staff
          ? { id: req.staff.id, restaurant_id: req.staff.restaurant_id }
          : undefined,
        guestSession: req.guestSession,
      },
      request_type
    );
    res.status(201).json(data);
  })
);

export const publicTakeawayRouter = Router();
publicTakeawayRouter.get(
  '/takeaway/:id',
  asyncHandler(async (req, res) => {
    const deviceToken =
      typeof req.query.device_token === 'string' ? req.query.device_token : '';
    const data = await getPublicTakeawayOrder(
      String(req.params.id),
      deviceToken
    );
    res.status(200).json(data);
  })
);

export const staffFloorRouter = Router();
staffFloorRouter.use(requireWaiterOrAbove);

staffFloorRouter.get(
  '/floor-overview',
  asyncHandler(async (req, res) => {
    const data = await getStaffFloorOverview(req.staff!.restaurant_id);
    res.status(200).json(data);
  })
);

staffFloorRouter.patch(
  '/service-requests/:id/attend',
  asyncHandler(async (req, res) => {
    const data = await attendServiceRequest(
      req.staff!.restaurant_id,
      req.staff!.id,
      String(req.params.id)
    );
    res.status(200).json(data);
  })
);

staffFloorRouter.post(
  '/sessions/:id/move',
  asyncHandler(async (req, res) => {
    const { target_table_id } = moveTableSchema.parse(req.body);
    const data = await moveTableSession(
      req.staff!.restaurant_id,
      String(req.params.id),
      target_table_id
    );
    res.status(200).json(data);
  })
);

staffFloorRouter.post(
  '/sessions/merge',
  asyncHandler(async (req, res) => {
    const { primary_session_id, table_ids } = mergeTablesSchema.parse(req.body);
    const data = await mergeTablesIntoSession(
      req.staff!.restaurant_id,
      primary_session_id,
      table_ids
    );
    res.status(200).json(data);
  })
);
