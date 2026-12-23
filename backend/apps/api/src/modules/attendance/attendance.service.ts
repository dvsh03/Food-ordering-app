import { ApiErrorCode } from '@food-platform/shared';
import { AttendanceStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';
import { pinAttemptGuard } from '../../utils/pin-lockout.js';
import { getZonedClock } from '../../utils/store-status.js';

const LATE_GRACE_MINUTES = 15;
const ABSENT_THRESHOLD_MINUTES = 30;

export interface ShiftSlotInput {
  day_of_week: number;
  shift_start_minutes: number;
  shift_end_minutes: number;
  is_day_off: boolean;
}

export async function replaceStaffShifts(
  restaurantId: string,
  staffId: string,
  shifts: readonly ShiftSlotInput[]
) {
  const staff = await prisma.staffUser.findFirst({
    where: { id: staffId, restaurant_id: restaurantId },
  });
  if (!staff) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Staff member not found.');
  }

  return prisma.$transaction(async (tx) => {
    await tx.staffShift.deleteMany({ where: { staff_id: staffId } });
    await tx.staffShift.createMany({
      data: shifts.map((s) => ({
        staff_id: staffId,
        day_of_week: s.day_of_week,
        shift_start_minutes: s.is_day_off ? 0 : s.shift_start_minutes,
        shift_end_minutes: s.is_day_off ? 0 : s.shift_end_minutes,
        is_day_off: s.is_day_off,
      })),
    });

    return tx.staffShift.findMany({
      where: { staff_id: staffId },
      orderBy: { day_of_week: 'asc' },
    });
  });
}

async function verifyDeviceStaffPin(
  device: { id: string; restaurant_id: string },
  staffId: string,
  pin: string
) {
  const lockoutKey = `attendance:${device.id}`;
  pinAttemptGuard.assertAllowed(lockoutKey);

  const staff = await prisma.staffUser.findFirst({
    where: {
      id: staffId,
      restaurant_id: device.restaurant_id,
      is_active: true,
    },
    include: {
      restaurant: { select: { timezone: true } },
      shifts: true,
    },
  });

  if (!staff) {
    pinAttemptGuard.recordFailure(lockoutKey);
    throw new AppError(
      401,
      ApiErrorCode.UNAUTHORIZED,
      'Invalid staff member or PIN.'
    );
  }

  const valid = await bcrypt.compare(pin, staff.pin_hash);
  if (!valid) {
    pinAttemptGuard.recordFailure(lockoutKey);
    throw new AppError(
      401,
      ApiErrorCode.UNAUTHORIZED,
      'Invalid staff member or PIN.'
    );
  }

  pinAttemptGuard.reset(lockoutKey);
  return staff;
}

export async function clockInOnCounterTablet(
  device: { id: string; restaurant_id: string },
  input: { staff_id: string; pin: string; checkin_photo_url?: string | null }
) {
  const staff = await verifyDeviceStaffPin(device, input.staff_id, input.pin);
  const now = new Date();
  const clock = getZonedClock(staff.restaurant.timezone, now);

  const existing = await prisma.attendanceLog.findUnique({
    where: {
      staff_id_business_date: {
        staff_id: staff.id,
        business_date: clock.businessDate,
      },
    },
  });

  if (existing) {
    throw new AppError(
      409,
      'ALREADY_CLOCKED_IN',
      `${staff.full_name} has already clocked in today.`
    );
  }

  const shift = staff.shifts.find((s) => s.day_of_week === clock.dayOfWeek);
  let status: AttendanceStatus = AttendanceStatus.PRESENT;
  let minutesLate = 0;

  if (shift && !shift.is_day_off) {
    const diff = clock.minutesSinceMidnight - shift.shift_start_minutes;
    if (diff > LATE_GRACE_MINUTES) {
      status = AttendanceStatus.LATE;
      minutesLate = diff;
    }
  }

  const log = await prisma.attendanceLog.create({
    data: {
      staff_id: staff.id,
      registered_device_id: device.id,
      business_date: clock.businessDate,
      clock_in_at: now,
      checkin_photo_url: input.checkin_photo_url ?? null,
      status,
      minutes_late: minutesLate,
    },
  });

  return {
    attendance: log,
    staff: { id: staff.id, full_name: staff.full_name, role: staff.role },
  };
}

export async function clockOutOnCounterTablet(
  device: { id: string; restaurant_id: string },
  input: { staff_id: string; pin: string }
) {
  const staff = await verifyDeviceStaffPin(device, input.staff_id, input.pin);
  const now = new Date();
  const clock = getZonedClock(staff.restaurant.timezone, now);

  const existing = await prisma.attendanceLog.findUnique({
    where: {
      staff_id_business_date: {
        staff_id: staff.id,
        business_date: clock.businessDate,
      },
    },
  });

  if (!existing) {
    throw new AppError(
      404,
      ApiErrorCode.NOT_FOUND,
      'No active clock-in record found for today.'
    );
  }

  if (existing.clock_out_at) {
    throw new AppError(
      409,
      'ALREADY_CLOCKED_OUT',
      `${staff.full_name} has already clocked out today.`
    );
  }

  const updated = await prisma.attendanceLog.update({
    where: { id: existing.id },
    data: { clock_out_at: now },
  });

  return {
    attendance: updated,
    staff: { id: staff.id, full_name: staff.full_name, role: staff.role },
  };
}

export async function getAdminAttendanceByDate(
  restaurantId: string,
  dateStr?: string
) {
  const restaurant = await prisma.restaurant.findUniqueOrThrow({
    where: { id: restaurantId },
    select: { timezone: true },
  });

  const now = new Date();
  const localNow = getZonedClock(restaurant.timezone, now);

  const targetDate = dateStr
    ? new Date(`${dateStr}T00:00:00.000Z`)
    : localNow.businessDate;

  if (Number.isNaN(targetDate.getTime())) {
    throw new AppError(
      400,
      ApiErrorCode.VALIDATION_ERROR,
      'Invalid date format. Use YYYY-MM-DD.'
    );
  }

  const targetDayOfWeek = targetDate.getUTCDay();
  const isToday =
    targetDate.getTime() === localNow.businessDate.getTime();
  const isPastDate = targetDate.getTime() < localNow.businessDate.getTime();

  const staffList = await prisma.staffUser.findMany({
    where: { restaurant_id: restaurantId, is_active: true },
    include: {
      shifts: { where: { day_of_week: targetDayOfWeek } },
      attendance_logs: {
        where: { business_date: targetDate },
        include: {
          registered_device: { select: { id: true, device_name: true } },
        },
      },
    },
    orderBy: [{ role: 'asc' }, { full_name: 'asc' }],
  });

  const summary = {
    scheduled: 0,
    present: 0,
    late: 0,
    absent: 0,
    on_leave: 0,
    missed_clock_out: 0,
  };

  const rows = staffList.map((staff) => {
    const shift = staff.shifts[0] ?? null;
    const log = staff.attendance_logs[0] ?? null;
    const isScheduled = Boolean(shift && !shift.is_day_off);

    if (isScheduled) summary.scheduled += 1;

    let effectiveStatus: string = 'UNSCHEDULED';
    if (log) {
      if (isPastDate && !log.clock_out_at) {
        effectiveStatus = AttendanceStatus.MISSED_CLOCK_OUT;
        summary.missed_clock_out += 1;
      } else {
        effectiveStatus = log.status;
      }

      if (log.status === AttendanceStatus.PRESENT) summary.present += 1;
      else if (log.status === AttendanceStatus.LATE) summary.late += 1;
      else if (log.status === AttendanceStatus.ON_LEAVE) summary.on_leave += 1;
      else if (log.status === AttendanceStatus.ABSENT) summary.absent += 1;
    } else if (isScheduled) {
      const overdueToday =
        isToday &&
        localNow.minutesSinceMidnight >
          shift!.shift_start_minutes + ABSENT_THRESHOLD_MINUTES;
      if (isPastDate || overdueToday) {
        effectiveStatus = AttendanceStatus.ABSENT;
        summary.absent += 1;
      } else {
        effectiveStatus = 'UPCOMING';
      }
    } else if (shift?.is_day_off) {
      effectiveStatus = 'WEEKLY_OFF';
    }

    return {
      staff_id: staff.id,
      full_name: staff.full_name,
      role: staff.role,
      shift: shift
        ? {
            shift_start_minutes: shift.shift_start_minutes,
            shift_end_minutes: shift.shift_end_minutes,
            is_day_off: shift.is_day_off,
          }
        : null,
      effective_status: effectiveStatus,
      log,
    };
  });

  return {
    date: targetDate.toISOString().slice(0, 10),
    summary,
    rows,
  };
}

export async function correctAttendanceLog(
  restaurantId: string,
  managerId: string,
  attendanceId: string,
  input: {
    clock_out_at?: string | null;
    status?: AttendanceStatus;
    edit_note: string;
  }
) {
  const existing = await prisma.attendanceLog.findFirst({
    where: {
      id: attendanceId,
      staff: { restaurant_id: restaurantId },
    },
  });

  if (!existing) {
    throw new AppError(
      404,
      ApiErrorCode.NOT_FOUND,
      'Attendance log record not found.'
    );
  }

  return prisma.attendanceLog.update({
    where: { id: attendanceId },
    data: {
      ...(input.clock_out_at !== undefined
        ? {
            clock_out_at: input.clock_out_at
              ? new Date(input.clock_out_at)
              : null,
          }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      edited_by_manager_id: managerId,
      edit_note: input.edit_note,
    },
  });
}

export async function markStaffOnLeave(
  restaurantId: string,
  managerId: string,
  input: { staff_id: string; date: string; edit_note?: string }
) {
  const staff = await prisma.staffUser.findFirst({
    where: { id: input.staff_id, restaurant_id: restaurantId },
  });
  if (!staff) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Staff member not found.');
  }

  const businessDate = new Date(`${input.date}T00:00:00.000Z`);
  if (Number.isNaN(businessDate.getTime())) {
    throw new AppError(
      400,
      ApiErrorCode.VALIDATION_ERROR,
      'Invalid date format. Use YYYY-MM-DD.'
    );
  }

  // AttendanceLog requires a registered_device_id FK; use first active store device or reject cleanly
  const storeDevice = await prisma.registeredDevice.findFirst({
    where: { restaurant_id: restaurantId },
    select: { id: true },
  });
  if (!storeDevice) {
    throw new AppError(
      409,
      'NO_REGISTERED_DEVICE',
      'Register at least one store tablet before logging attendance records.'
    );
  }

  return prisma.attendanceLog.upsert({
    where: {
      staff_id_business_date: {
        staff_id: staff.id,
        business_date: businessDate,
      },
    },
    create: {
      staff_id: staff.id,
      registered_device_id: storeDevice.id,
      business_date: businessDate,
      clock_in_at: businessDate,
      status: AttendanceStatus.ON_LEAVE,
      minutes_late: 0,
      edited_by_manager_id: managerId,
      edit_note: input.edit_note ?? 'Approved Leave',
    },
    update: {
      status: AttendanceStatus.ON_LEAVE,
      minutes_late: 0,
      edited_by_manager_id: managerId,
      edit_note: input.edit_note ?? 'Approved Leave',
    },
  });
}
