'use client';

import React from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui';
import {
  buildCloseTimeOptions,
  buildOpenTimeOptions,
  DAY_NAMES,
  ORDERED_DAY_INDICES,
  type OperatingHourDraft,
} from '@/lib/time';

const OPEN_OPTIONS = buildOpenTimeOptions();
const CLOSE_OPTIONS = buildCloseTimeOptions();

export interface OperatingHoursEditorProps {
  slots: OperatingHourDraft[];
  onChange: (nextSlots: OperatingHourDraft[]) => void;
}

/**
 * Shared 7-day operating hours editor supporting split shifts, past-midnight closing
 * (up to 05:00 AM next day), and a 1-click "Copy Monday to All Days" shortcut.
 */
export function OperatingHoursEditor({
  slots,
  onChange,
}: OperatingHoursEditorProps) {
  const getSlotsForDay = (day: number) =>
    slots
      .map((slot, index) => ({ slot, index }))
      .filter((entry) => entry.slot.day_of_week === day);

  const toggleDayClosed = (day: number, closed: boolean) => {
    const remaining = slots.filter((s) => s.day_of_week !== day);
    const updatedDaySlots: OperatingHourDraft[] = closed
      ? [
          {
            day_of_week: day,
            open_time_minutes: 0,
            close_time_minutes: 1,
            is_closed: true,
          },
        ]
      : [
          {
            day_of_week: day,
            open_time_minutes: 660,
            close_time_minutes: 1380,
            is_closed: false,
          },
        ];
    onChange([...remaining, ...updatedDaySlots]);
  };

  const updateSlotField = (
    index: number,
    patch: Partial<OperatingHourDraft>
  ) => {
    onChange(
      slots.map((slot, i) => (i === index ? { ...slot, ...patch } : slot))
    );
  };

  const addSplitShift = (day: number) => {
    const daySlots = slots.filter((s) => s.day_of_week === day && !s.is_closed);
    if (daySlots.length >= 3) return;
    const lastClose =
      daySlots.length > 0
        ? daySlots[daySlots.length - 1].close_time_minutes
        : 660;
    const nextOpen = Math.min(1380, lastClose + 60);
    const nextClose = Math.min(1740, nextOpen + 240);
    onChange([
      ...slots.filter((s) => !(s.day_of_week === day && s.is_closed)),
      {
        day_of_week: day,
        open_time_minutes: nextOpen,
        close_time_minutes: Math.max(nextOpen + 30, nextClose),
        is_closed: false,
      },
    ]);
  };

  const removeSlot = (index: number, day: number) => {
    const daySlots = slots.filter((s) => s.day_of_week === day);
    if (daySlots.length <= 1) {
      toggleDayClosed(day, true);
      return;
    }
    onChange(slots.filter((_, i) => i !== index));
  };

  const copyMondayToAll = () => {
    const mondaySlots = slots.filter((s) => s.day_of_week === 1);
    if (mondaySlots.length === 0) return;

    const copied: OperatingHourDraft[] = [];
    for (const day of ORDERED_DAY_INDICES) {
      for (const m of mondaySlots) {
        copied.push({ ...m, day_of_week: day });
      }
    }
    onChange(copied);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Supports split lunch/dinner shifts and past-midnight closing times
          (e.g. 2:00 AM +1 day).
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={copyMondayToAll}
          title="Copy Monday schedule to Tuesday–Sunday"
        >
          <Copy className="h-3.5 w-3.5" />
          Copy Monday to All Days
        </Button>
      </div>

      <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
        {ORDERED_DAY_INDICES.map((day) => {
          const dayEntries = getSlotsForDay(day);
          const isClosed =
            dayEntries.length === 0 ||
            dayEntries.every((e) => e.slot.is_closed);

          return (
            <div
              key={day}
              className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="flex min-w-[140px] items-center justify-between gap-3 pt-1 sm:justify-start">
                <span className="text-sm font-semibold text-slate-800">
                  {DAY_NAMES[day]}
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={!isClosed}
                    onChange={(e) => toggleDayClosed(day, !e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                  />
                  <span>{isClosed ? 'Closed' : 'Open'}</span>
                </label>
              </div>

              <div className="flex flex-1 flex-col gap-2">
                {isClosed ? (
                  <p className="py-1 text-sm text-slate-400">Closed all day</p>
                ) : (
                  dayEntries.map(({ slot, index }) => (
                    <div
                      key={`${day}-${index}`}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <select
                        value={slot.open_time_minutes}
                        onChange={(e) =>
                          updateSlotField(index, {
                            open_time_minutes: Number(e.target.value),
                          })
                        }
                        aria-label={`${DAY_NAMES[day]} open time`}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                      >
                        {OPEN_OPTIONS.map((opt) => (
                          <option key={opt.minutes} value={opt.minutes}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <span className="text-xs text-slate-400">to</span>
                      <select
                        value={slot.close_time_minutes}
                        onChange={(e) =>
                          updateSlotField(index, {
                            close_time_minutes: Number(e.target.value),
                          })
                        }
                        aria-label={`${DAY_NAMES[day]} close time`}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                      >
                        {CLOSE_OPTIONS.filter(
                          (opt) => opt.minutes > slot.open_time_minutes
                        ).map((opt) => (
                          <option key={opt.minutes} value={opt.minutes}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      {dayEntries.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSlot(index, day)}
                          aria-label="Remove shift"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))
                )}

                {!isClosed && dayEntries.length < 3 && (
                  <div>
                    <button
                      type="button"
                      onClick={() => addSplitShift(day)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add split shift
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
