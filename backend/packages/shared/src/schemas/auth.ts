import { z } from 'zod';
import { DeviceType, Role } from '../constants/enums.js';

export const ownerRegisterSchema = z.object({
  full_name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
  restaurant_name: z.string().trim().min(2).max(120),
  pin: z
    .string()
    .regex(/^\d{4}$/, 'PIN must be exactly 4 digits')
    .optional(),
});

export const ownerLoginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Reset token is invalid or missing').max(256),
  new_password: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128),
});

export const registerDeviceSchema = z.object({
  device_name: z.string().trim().min(2).max(80),
  device_type: z.enum([DeviceType.COUNTER_TABLET, DeviceType.KDS_SCREEN]),
});

export const staffPinSwitchSchema = z.object({
  staff_id: z.string().min(1),
  pin: z.string().regex(/^\d{4}$/, 'PIN must be exactly 4 digits'),
});

export const managerVerifyPinSchema = z.object({
  pin: z.string().regex(/^\d{4}$/, 'Manager PIN must be exactly 4 digits'),
});

export const createStaffSchema = z.object({
  full_name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase().nullable().optional(),
  role: z.enum([Role.MANAGER, Role.WAITER_CASHIER, Role.KITCHEN]),
  pin: z.string().regex(/^\d{4}$/, 'PIN must be exactly 4 digits'),
  assigned_station_ids: z.array(z.string()).nullable().optional(),
  assigned_floor_ids: z.array(z.string()).nullable().optional(),
});

export const updateStaffSchema = z.object({
  full_name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().toLowerCase().nullable().optional(),
  role: z.enum([Role.MANAGER, Role.WAITER_CASHIER, Role.KITCHEN]).optional(),
  pin: z
    .string()
    .regex(/^\d{4}$/, 'PIN must be exactly 4 digits')
    .optional(),
  assigned_station_ids: z.array(z.string()).nullable().optional(),
  assigned_floor_ids: z.array(z.string()).nullable().optional(),
  is_active: z.boolean().optional(),
});

export type OwnerRegisterInput = z.infer<typeof ownerRegisterSchema>;
export type OwnerLoginInput = z.infer<typeof ownerLoginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type RegisterDeviceInput = z.infer<typeof registerDeviceSchema>;
export type StaffPinSwitchInput = z.infer<typeof staffPinSwitchSchema>;
export type ManagerVerifyPinInput = z.infer<typeof managerVerifyPinSchema>;
export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
