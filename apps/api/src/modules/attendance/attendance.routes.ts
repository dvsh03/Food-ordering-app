import { AttendanceStatus, DeviceType } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import {
  requireManager,
  requireRegisteredDevice,
} from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import {
  clockInOnCounterTablet,
  clockOutOnCounterTablet,
  correctAttendanceLog,
  getAdminAttendanceByDate,
  markStaffOnLeave,
  replaceStaffShifts,
} from './attendance.service.js';

const updateShiftsSchema = z.object({
  shifts: z
    .array(
      z.object({
        day_of_week: z.number().int().min(0).max(6),
        shift_start_minutes: z.number().int().min(0).max(1439),
        shift_end_minutes: z.number().int().min(0).max(2879),
        is_day_off: z.boolean().default(false),
      })
    )
    .min(1)
    .max(7),
});

const clockInSchema = z.object({
  staff_id: z.string().min(1),
  pin: z.string().regex(/^\d{4}$/, 'PIN must be 4 digits'),
  checkin_photo_url: z.string().url().nullable().optional(),
});

const clockOutSchema = z.object({
  staff_id: z.string().min(1),
  pin: z.string().regex(/^\d{4}$/, 'PIN must be 4 digits'),
});

const correctAttendanceSchema = z.object({
  clock_out_at: z.string().datetime().nullable().optional(),
  status: z
    .enum([
      AttendanceStatus.PRESENT,
      AttendanceStatus.LATE,
      AttendanceStatus.ABSENT,
      AttendanceStatus.ON_LEAVE,
      AttendanceStatus.MISSED_CLOCK_OUT,
    ])
    .optional(),
  edit_note: z.string().trim().min(2).max(240),
});

const markLeaveSchema = z.object({
  staff_id: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  edit_note: z.string().trim().max(240).optional(),
});

export const attendanceRouter = Router();

// Strictly locked to Counter Tablet — personal phones get 403 Forbidden
attendanceRouter.post(
  '/clock-in',
  requireRegisteredDevice(DeviceType.COUNTER_TABLET),
  asyncHandler(async (req, res) => {
    const input = clockInSchema.parse(req.body);
    const data = await clockInOnCounterTablet(req.registeredDevice!, input);
    res.status(201).json(data);
  })
);

attendanceRouter.post(
  '/clock-out',
  requireRegisteredDevice(DeviceType.COUNTER_TABLET),
  asyncHandler(async (req, res) => {
    const input = clockOutSchema.parse(req.body);
    const data = await clockOutOnCounterTablet(req.registeredDevice!, input);
    res.status(200).json(data);
  })
);

export const adminAttendanceRouter = Router();
adminAttendanceRouter.use(requireManager);

adminAttendanceRouter.put(
  '/staff/:id/shifts',
  asyncHandler(async (req, res) => {
    const { shifts } = updateShiftsSchema.parse(req.body);
    const updated = await replaceStaffShifts(
      req.staff!.restaurant_id,
      String(req.params.id),
      shifts
    );
    res.status(200).json({ shifts: updated });
  })
);

adminAttendanceRouter.get(
  '/attendance',
  asyncHandler(async (req, res) => {
    const dateStr =
      typeof req.query.date === 'string' && req.query.date.length > 0
        ? req.query.date
        : undefined;
    const data = await getAdminAttendanceByDate(
      req.staff!.restaurant_id,
      dateStr
    );
    res.status(200).json(data);
  })
);

adminAttendanceRouter.patch(
  '/attendance/:id',
  asyncHandler(async (req, res) => {
    const input = correctAttendanceSchema.parse(req.body);
    const attendance = await correctAttendanceLog(
      req.staff!.restaurant_id,
      req.staff!.id,
      String(req.params.id),
      input
    );
    res.status(200).json({ attendance });
  })
);

adminAttendanceRouter.post(
  '/attendance/leave',
  asyncHandler(async (req, res) => {
    const input = markLeaveSchema.parse(req.body);
    const attendance = await markStaffOnLeave(
      req.staff!.restaurant_id,
      req.staff!.id,
      input
    );
    res.status(201).json({ attendance });
  })
);
