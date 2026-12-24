export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** Ordered Monday..Sunday for friendlier restaurant scheduling UI. */
export const ORDERED_DAY_INDICES = [1, 2, 3, 4, 5, 6, 0] as const;

export interface TimeOption {
  minutes: number;
  label: string;
}

export function formatMinutesLabel(minutes: number): string {
  const isNextDay = minutes >= 1440;
  const normalized = minutes % 1440;
  const hour24 = Math.floor(normalized / 60);
  const min = normalized % 60;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const base = `${hour12}:${String(min).padStart(2, '0')} ${period}`;
  return isNextDay ? `${base} (+1 day)` : base;
}

export function buildOpenTimeOptions(): TimeOption[] {
  const options: TimeOption[] = [];
  for (let m = 0; m < 1440; m += 30) {
    options.push({ minutes: m, label: formatMinutesLabel(m) });
  }
  return options;
}

/**
 * Supports closing times up to 05:00 AM next day (1740 mins) for late-night venues.
 */
export function buildCloseTimeOptions(): TimeOption[] {
  const options: TimeOption[] = [];
  for (let m = 30; m <= 1740; m += 30) {
    options.push({ minutes: m, label: formatMinutesLabel(m) });
  }
  options.push({ minutes: 1439, label: '11:59 PM' });
  return options.sort((a, b) => a.minutes - b.minutes);
}

export interface OperatingHourDraft {
  day_of_week: number;
  open_time_minutes: number;
  close_time_minutes: number;
  is_closed: boolean;
}

export function createDefaultWeekHours(): OperatingHourDraft[] {
  return ORDERED_DAY_INDICES.map((day) => ({
    day_of_week: day,
    open_time_minutes: 660, // 11:00 AM
    close_time_minutes: 1380, // 11:00 PM
    is_closed: false,
  }));
}
