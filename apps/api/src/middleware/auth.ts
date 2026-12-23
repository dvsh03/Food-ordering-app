import { ApiErrorCode } from '@food-platform/shared';
import { DeviceType, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/app-error.js';
import {
  type GuestSessionJwtPayload,
  type ManagerOverrideJwtPayload,
  type StaffJwtPayload,
  verifyJwt,
} from '../utils/auth-tokens.js';

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

function toStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((item): item is string => typeof item === 'string');
}

export function requireAuth(allowedRoles?: readonly Role[]) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        throw new AppError(
          401,
          ApiErrorCode.UNAUTHORIZED,
          'Authentication token is required.'
        );
      }

      let payload: StaffJwtPayload;
      try {
        payload = verifyJwt<StaffJwtPayload>(token);
      } catch {
        throw new AppError(
          401,
          ApiErrorCode.UNAUTHORIZED,
          'Invalid or expired authentication token.'
        );
      }

      if (
        payload.token_kind !== 'STAFF_PORTAL' &&
        payload.token_kind !== 'STAFF_PIN_SESSION'
      ) {
        throw new AppError(
          401,
          ApiErrorCode.UNAUTHORIZED,
          'Token is not valid for staff access.'
        );
      }

      const staff = await prisma.staffUser.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          restaurant_id: true,
          role: true,
          full_name: true,
          assigned_station_ids: true,
          assigned_floor_ids: true,
          is_active: true,
        },
      });

      if (!staff || !staff.is_active) {
        throw new AppError(
          401,
          ApiErrorCode.UNAUTHORIZED,
          'Staff account is inactive or no longer exists.'
        );
      }

      if (allowedRoles && !allowedRoles.includes(staff.role)) {
        throw new AppError(
          403,
          ApiErrorCode.FORBIDDEN,
          'You do not have permission to perform this action.'
        );
      }

      req.staff = {
        id: staff.id,
        restaurant_id: staff.restaurant_id,
        role: staff.role,
        full_name: staff.full_name,
        assigned_station_ids: toStringArray(staff.assigned_station_ids),
        assigned_floor_ids: toStringArray(staff.assigned_floor_ids),
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}

export const requireOwner = requireAuth([Role.OWNER]);
export const requireManager = requireAuth([Role.OWNER, Role.MANAGER]);
export const requireWaiterOrAbove = requireAuth([
  Role.OWNER,
  Role.MANAGER,
  Role.WAITER_CASHIER,
]);
export const requireKitchenOrAbove = requireAuth([
  Role.OWNER,
  Role.MANAGER,
  Role.WAITER_CASHIER,
  Role.KITCHEN,
]);

export async function optionalStaffAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      next();
      return;
    }

    let payload: StaffJwtPayload;
    try {
      payload = verifyJwt<StaffJwtPayload>(token);
    } catch {
      next();
      return;
    }

    if (
      payload.token_kind !== 'STAFF_PORTAL' &&
      payload.token_kind !== 'STAFF_PIN_SESSION'
    ) {
      next();
      return;
    }

    const staff = await prisma.staffUser.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        restaurant_id: true,
        role: true,
        full_name: true,
        assigned_station_ids: true,
        assigned_floor_ids: true,
        is_active: true,
      },
    });

    if (staff && staff.is_active) {
      req.staff = {
        id: staff.id,
        restaurant_id: staff.restaurant_id,
        role: staff.role,
        full_name: staff.full_name,
        assigned_station_ids: toStringArray(staff.assigned_station_ids),
        assigned_floor_ids: toStringArray(staff.assigned_floor_ids),
      };
    }

    next();
  } catch (err) {
    next(err);
  }
}

export async function requireGuestOrStaff(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const bearerToken = extractBearerToken(req);
    const guestHeader = req.headers['x-guest-token'];
    const token =
      typeof guestHeader === 'string' && guestHeader.trim().length > 0
        ? guestHeader.trim()
        : bearerToken;

    if (!token) {
      throw new AppError(
        401,
        ApiErrorCode.UNAUTHORIZED,
        'Session authorization token is required.'
      );
    }

    let decoded: StaffJwtPayload | GuestSessionJwtPayload;
    try {
      decoded = verifyJwt<StaffJwtPayload | GuestSessionJwtPayload>(token);
    } catch {
      throw new AppError(
        401,
        ApiErrorCode.UNAUTHORIZED,
        'Invalid or expired session token.'
      );
    }

    if (decoded.token_kind === 'GUEST_SESSION') {
      req.guestSession = {
        device_token: decoded.sub,
        restaurant_id: decoded.restaurant_id,
        table_session_id: decoded.table_session_id,
      };
      next();
      return;
    }

    if (
      decoded.token_kind === 'STAFF_PORTAL' ||
      decoded.token_kind === 'STAFF_PIN_SESSION'
    ) {
      const staff = await prisma.staffUser.findUnique({
        where: { id: decoded.sub },
        select: {
          id: true,
          restaurant_id: true,
          role: true,
          full_name: true,
          assigned_station_ids: true,
          assigned_floor_ids: true,
          is_active: true,
        },
      });

      if (!staff || !staff.is_active) {
        throw new AppError(
          401,
          ApiErrorCode.UNAUTHORIZED,
          'Staff account is inactive.'
        );
      }

      req.staff = {
        id: staff.id,
        restaurant_id: staff.restaurant_id,
        role: staff.role,
        full_name: staff.full_name,
        assigned_station_ids: toStringArray(staff.assigned_station_ids),
        assigned_floor_ids: toStringArray(staff.assigned_floor_ids),
      };
      next();
      return;
    }

    throw new AppError(401, ApiErrorCode.UNAUTHORIZED, 'Invalid token type.');
  } catch (err) {
    next(err);
  }
}

export function requireRegisteredDevice(requiredDeviceType?: DeviceType) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const rawHeader = req.headers['x-device-token'];
      const deviceToken =
        typeof rawHeader === 'string' ? rawHeader.trim() : null;

      if (!deviceToken || !deviceToken.includes('.')) {
        throw new AppError(
          403,
          ApiErrorCode.FORBIDDEN,
          'Registered store terminal token is required.'
        );
      }

      const separatorIdx = deviceToken.indexOf('.');
      const deviceId = deviceToken.slice(0, separatorIdx);
      const rawSecret = deviceToken.slice(separatorIdx + 1);

      if (!deviceId || !rawSecret) {
        throw new AppError(
          403,
          ApiErrorCode.FORBIDDEN,
          'Malformed store terminal token.'
        );
      }

      const device = await prisma.registeredDevice.findUnique({
        where: { id: deviceId },
      });

      if (!device || !device.is_active) {
        throw new AppError(
          403,
          ApiErrorCode.FORBIDDEN,
          'This device is not registered or has been deactivated.'
        );
      }

      const validSecret = await bcrypt.compare(
        rawSecret,
        device.device_secret_hash
      );
      if (!validSecret) {
        throw new AppError(
          403,
          ApiErrorCode.FORBIDDEN,
          'Invalid store terminal credentials.'
        );
      }

      if (requiredDeviceType && device.device_type !== requiredDeviceType) {
        throw new AppError(
          403,
          ApiErrorCode.FORBIDDEN,
          `This action requires a registered ${requiredDeviceType} terminal.`
        );
      }

      req.registeredDevice = {
        id: device.id,
        restaurant_id: device.restaurant_id,
        device_name: device.device_name,
        device_type: device.device_type,
      };

      // Update last_seen_at in background without blocking the request
      void prisma.registeredDevice
        .update({
          where: { id: device.id },
          data: { last_seen_at: new Date() },
        })
        .catch(() => undefined);

      next();
    } catch (err) {
      next(err);
    }
  };
}

export async function requireManagerOverride(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError(
        401,
        ApiErrorCode.UNAUTHORIZED,
        'Staff authentication is required.'
      );
    }

    const headerToken = req.headers['x-override-token'];
    const bodyToken =
      typeof req.body === 'object' &&
      req.body !== null &&
      'override_token' in req.body
        ? (req.body as Record<string, unknown>).override_token
        : undefined;

    const overrideToken =
      typeof headerToken === 'string' && headerToken.trim().length > 0
        ? headerToken.trim()
        : typeof bodyToken === 'string' && bodyToken.trim().length > 0
          ? bodyToken.trim()
          : null;

    if (!overrideToken) {
      throw new AppError(
        403,
        ApiErrorCode.MANAGER_PIN_REQUIRED,
        'Manager PIN override token is required for this action.'
      );
    }

    let payload: ManagerOverrideJwtPayload;
    try {
      payload = verifyJwt<ManagerOverrideJwtPayload>(overrideToken);
    } catch {
      throw new AppError(
        403,
        ApiErrorCode.MANAGER_PIN_REQUIRED,
        'Manager override token is invalid or expired. Please re-enter Manager PIN.'
      );
    }

    if (
      payload.token_kind !== 'MANAGER_OVERRIDE' ||
      payload.restaurant_id !== req.staff.restaurant_id ||
      (payload.role !== Role.OWNER && payload.role !== Role.MANAGER)
    ) {
      throw new AppError(
        403,
        ApiErrorCode.MANAGER_PIN_REQUIRED,
        'Invalid manager override authorization.'
      );
    }

    const manager = await prisma.staffUser.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        restaurant_id: true,
        full_name: true,
        role: true,
        is_active: true,
      },
    });

    if (
      !manager ||
      !manager.is_active ||
      manager.restaurant_id !== req.staff.restaurant_id ||
      (manager.role !== Role.OWNER && manager.role !== Role.MANAGER)
    ) {
      throw new AppError(
        403,
        ApiErrorCode.MANAGER_PIN_REQUIRED,
        'Authorizing manager account is no longer active.'
      );
    }

    req.overrideManager = {
      id: manager.id,
      full_name: manager.full_name,
      role: manager.role,
    };

    next();
  } catch (err) {
    next(err);
  }
}
