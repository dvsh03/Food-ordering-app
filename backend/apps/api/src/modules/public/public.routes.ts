import { joinTableSessionSchema } from '@food-platform/shared';
import { Router } from 'express';
import { asyncHandler } from '../../utils/async-handler.js';
import { joinTableSession } from '../orders/orders.service.js';
import {
  getPublicBootstrap,
  getPublicMenu,
  getPublicTableInfo,
} from './public.service.js';

export const publicRouter = Router();

publicRouter.get(
  '/bootstrap',
  asyncHandler(async (req, res) => {
    const slug =
      typeof req.query.restaurant_slug === 'string'
        ? req.query.restaurant_slug
        : undefined;
    const restaurantId =
      typeof req.query.restaurant_id === 'string'
        ? req.query.restaurant_id
        : undefined;
    const data = await getPublicBootstrap(slug, restaurantId);
    res.status(200).json(data);
  })
);

publicRouter.get(
  '/table/:qr_token',
  asyncHandler(async (req, res) => {
    const data = await getPublicTableInfo(String(req.params.qr_token));
    res.status(200).json(data);
  })
);

publicRouter.get(
  '/menu',
  asyncHandler(async (req, res) => {
    const slug =
      typeof req.query.restaurant_slug === 'string'
        ? req.query.restaurant_slug
        : undefined;
    const restaurantId =
      typeof req.query.restaurant_id === 'string'
        ? req.query.restaurant_id
        : undefined;
    const data = await getPublicMenu(slug, restaurantId);
    res.status(200).json(data);
  })
);

publicRouter.post(
  '/sessions/join',
  asyncHandler(async (req, res) => {
    const input = joinTableSessionSchema.parse(req.body);
    const data = await joinTableSession(input);
    res.status(200).json(data);
  })
);
