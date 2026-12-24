import {
  forgotPasswordSchema,
  managerVerifyPinSchema,
  ownerLoginSchema,
  ownerRegisterSchema,
  registerDeviceSchema,
  resetPasswordSchema,
  staffPinSwitchSchema,
} from '@food-platform/shared';
import { Router } from 'express';
import {
  requireKitchenOrAbove,
  requireManager,
  requireRegisteredDevice,
  requireWaiterOrAbove,
} from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import {
  getCurrentStaffContext,
  listDeviceStaff,
  listStoreDevices,
  loginOwnerOrManager,
  registerOwner,
  registerStoreDevice,
  requestPasswordReset,
  resetPasswordWithToken,
  revokeStoreDevice,
  switchStaffByPin,
  verifyManagerOverridePin,
} from './auth.service.js';

export const authRouter = Router();

authRouter.post(
  '/owner/register',
  asyncHandler(async (req, res) => {
    const input = ownerRegisterSchema.parse(req.body);
    const result = await registerOwner(input);
    res.status(201).json(result);
  })
);

authRouter.post(
  '/owner/login',
  asyncHandler(async (req, res) => {
    const input = ownerLoginSchema.parse(req.body);
    const result = await loginOwnerOrManager(input);
    res.status(200).json(result);
  })
);

authRouter.post(
  '/owner/forgot-password',
  asyncHandler(async (req, res) => {
    const input = forgotPasswordSchema.parse(req.body);
    const result = await requestPasswordReset(input);
    res.status(200).json(result);
  })
);

authRouter.post(
  '/owner/reset-password',
  asyncHandler(async (req, res) => {
    const input = resetPasswordSchema.parse(req.body);
    const result = await resetPasswordWithToken(input);
    res.status(200).json(result);
  })
);

authRouter.get(
  '/me',
  requireKitchenOrAbove,
  asyncHandler(async (req, res) => {
    const result = await getCurrentStaffContext(req.staff!.id);
    res.status(200).json(result);
  })
);

authRouter.post(
  '/device/register',
  requireManager,
  asyncHandler(async (req, res) => {
    const input = registerDeviceSchema.parse(req.body);
    const result = await registerStoreDevice(req.staff!.restaurant_id, input);
    res.status(201).json(result);
  })
);

authRouter.get(
  '/devices',
  requireManager,
  asyncHandler(async (req, res) => {
    const devices = await listStoreDevices(req.staff!.restaurant_id);
    res.status(200).json({ devices });
  })
);

authRouter.delete(
  '/devices/:id',
  requireManager,
  asyncHandler(async (req, res) => {
    const device = await revokeStoreDevice(
      req.staff!.restaurant_id,
      String(req.params.id)
    );
    res.status(200).json({ device });
  })
);

authRouter.get(
  '/device/staff-list',
  requireRegisteredDevice(),
  asyncHandler(async (req, res) => {
    const staff = await listDeviceStaff(req.registeredDevice!.restaurant_id);
    res.status(200).json({ staff });
  })
);

authRouter.post(
  '/staff/pin-switch',
  requireRegisteredDevice(),
  asyncHandler(async (req, res) => {
    const input = staffPinSwitchSchema.parse(req.body);
    const result = await switchStaffByPin(req.registeredDevice!, input);
    res.status(200).json(result);
  })
);

authRouter.post(
  '/manager/verify-pin',
  requireWaiterOrAbove,
  asyncHandler(async (req, res) => {
    const input = managerVerifyPinSchema.parse(req.body);
    const result = await verifyManagerOverridePin(req.staff!, input);
    res.status(200).json(result);
  })
);
