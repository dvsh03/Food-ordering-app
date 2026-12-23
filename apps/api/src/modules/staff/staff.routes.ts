import { createStaffSchema, updateStaffSchema } from '@food-platform/shared';
import { Router } from 'express';
import { requireManager } from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import {
  createAdminStaff,
  listAdminStaff,
  updateAdminStaff,
} from './staff.service.js';

export const adminStaffRouter = Router();

adminStaffRouter.use(requireManager);

adminStaffRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const staff = await listAdminStaff(req.staff!.restaurant_id);
    res.status(200).json({ staff });
  })
);

adminStaffRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const input = createStaffSchema.parse(req.body);
    const staffMember = await createAdminStaff(req.staff!.restaurant_id, input);
    res.status(201).json({ staff: staffMember });
  })
);

adminStaffRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const input = updateStaffSchema.parse(req.body);
    const staffMember = await updateAdminStaff(
      req.staff!.restaurant_id,
      String(req.params.id),
      { id: req.staff!.id, role: req.staff!.role },
      input
    );
    res.status(200).json({ staff: staffMember });
  })
);
