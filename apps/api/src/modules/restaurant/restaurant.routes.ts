import {
  createTaxSlabSchema,
  updateOperatingHoursSchema,
  updateRestaurantSchema,
  updateTaxSlabSchema,
} from '@food-platform/shared';
import { Router } from 'express';
import { requireManager } from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import {
  createTaxSlab,
  deleteTaxSlab,
  getAdminRestaurant,
  listTaxSlabs,
  replaceOperatingHours,
  updateAdminRestaurant,
  updateTaxSlab,
} from './restaurant.service.js';

export const adminRestaurantRouter = Router();

adminRestaurantRouter.use(requireManager);

adminRestaurantRouter.get(
  '/restaurant',
  asyncHandler(async (req, res) => {
    const restaurant = await getAdminRestaurant(req.staff!.restaurant_id);
    res.status(200).json({ restaurant });
  })
);

adminRestaurantRouter.patch(
  '/restaurant',
  asyncHandler(async (req, res) => {
    const input = updateRestaurantSchema.parse(req.body);
    const restaurant = await updateAdminRestaurant(req.staff!.restaurant_id, input);
    res.status(200).json({ restaurant });
  })
);

adminRestaurantRouter.put(
  '/hours',
  asyncHandler(async (req, res) => {
    const input = updateOperatingHoursSchema.parse(req.body);
    const operating_hours = await replaceOperatingHours(
      req.staff!.restaurant_id,
      input
    );
    res.status(200).json({ operating_hours });
  })
);

adminRestaurantRouter.get(
  '/tax-slabs',
  asyncHandler(async (req, res) => {
    const tax_slabs = await listTaxSlabs(req.staff!.restaurant_id);
    res.status(200).json({ tax_slabs });
  })
);

adminRestaurantRouter.post(
  '/tax-slabs',
  asyncHandler(async (req, res) => {
    const input = createTaxSlabSchema.parse(req.body);
    const tax_slab = await createTaxSlab(req.staff!.restaurant_id, input);
    res.status(201).json({ tax_slab });
  })
);

adminRestaurantRouter.patch(
  '/tax-slabs/:id',
  asyncHandler(async (req, res) => {
    const input = updateTaxSlabSchema.parse(req.body);
    const tax_slab = await updateTaxSlab(
      req.staff!.restaurant_id,
      String(req.params.id),
      input
    );
    res.status(200).json({ tax_slab });
  })
);

adminRestaurantRouter.delete(
  '/tax-slabs/:id',
  asyncHandler(async (req, res) => {
    const result = await deleteTaxSlab(
      req.staff!.restaurant_id,
      String(req.params.id)
    );
    res.status(200).json(result);
  })
);
