'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  Clock,
  Pencil,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import { Badge, Button, Modal } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { getAdminSession } from '@/lib/admin-auth';
import { todayIsoDate } from '@/lib/admin-csv';

interface AttendanceLogRecord {
  id: string;
  business_date: string;
  clock_in_at: string;
  clock_out_at: string | null;
  status: string;
  minutes_late: number;
  checkin_photo_url: string | null;
  edit_note: string | null;
  registered_device?: { id: string; device_name: string } | null;
}

interface AttendanceRow {
  staff_id: string;
  full_name: string;
  role: string;
  shift: {
    shift_start_minutes: number;
    shift_end_minutes: number;
    is_day_off: boolean;
  } | null;
  effective_status: string;
  log: AttendanceLogRecord | null;
}

interface AttendanceResponse {
  date: string;
  summary: {
    scheduled: number;
    present: number;
    late: number;
    absent: number;
    on_leave: number;
    missed_clock_out: number;
  };
  rows: AttendanceRow[];
}

interface ShiftEditorDay {
  day_of_week: number;
  label: string;
  is_day_off: boolean;
  startTime: string;
  endTime: string;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function minutesToHhMm(minutes: number): string {
  const clamped = Math.max(0, minutes % 1440);
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function hhMmToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  return h * 60 + m;
}

function createDefaultWeekShifts(): ShiftEditorDay[] {
  return DAY_NAMES.map((label, dayIdx) => ({
    day_of_week: dayIdx,
    label,
    is_day_off: dayIdx === 0,
    startTime: '09:00',
    endTime: '18:00',
  }));
}

function statusBadgeVariant(
  status: string
): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (status) {
    case 'PRESENT':
      return 'success';
    case 'LATE':
    case 'MISSED_CLOCK_OUT':
      return 'warning';
    case 'ABSENT':
      return 'danger';
    case 'ON_LEAVE':
      return 'info';
    default:
      return 'neutral';
  }
}

export default function AdminAttendancePage() {
  const [selectedDate, setSelectedDate] = useState(todayIsoDate);
  const [data, setData] = useState<AttendanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Shift editor modal
  const [shiftStaff, setShiftStaff] = useState<AttendanceRow | null>(null);
  const [weekShifts, setWeekShifts] = useState<ShiftEditorDay[]>(
    createDefaultWeekShifts
  );
  const [savingShift, setSavingShift] = useState(false);

  // Attendance correction / leave modal
  const [editTarget, setEditTarget] = useState<AttendanceRow | null>(null);
  const [editStatus, setEditStatus] = useState('PRESENT');
  const [editClockOut, setEditClockOut] = useState('');
  const [editNote, setEditNote] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const loadAttendance = useCallback(async (date: string) => {
    const session = getAdminSession();
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AttendanceResponse>(
        `/api/v1/admin/attendance?date=${date}`,
        { bearerToken: session.accessToken }
      );
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'API offline — connect backend to manage live attendance logs.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAttendance(selectedDate);
  }, [selectedDate, loadAttendance]);

  const openShiftEditor = (row: AttendanceRow) => {
    setShiftStaff(row);
    setWeekShifts(createDefaultWeekShifts());
  };

  const handleSaveShifts = async (e: React.FormEvent) => {
    e.preventDefault();
    const session = getAdminSession();
    if (!session || !shiftStaff) return;

    setSavingShift(true);
    setError(null);
    try {
      await apiRequest(`/api/v1/admin/staff/${shiftStaff.staff_id}/shifts`, {
        method: 'PUT',
        bearerToken: session.accessToken,
        body: {
          shifts: weekShifts.map((d) => {
            const startMin = hhMmToMinutes(d.startTime);
            let endMin = hhMmToMinutes(d.endTime);
            if (endMin <= startMin) {
              endMin += 1440; // Overnight shift support
            }
            return {
              day_of_week: d.day_of_week,
              shift_start_minutes: startMin,
              shift_end_minutes: endMin,
              is_day_off: d.is_day_off,
            };
          }),
        },
      });
      setNotice(`Saved weekly shift roster for ${shiftStaff.full_name}.`);
      setShiftStaff(null);
      await loadAttendance(selectedDate);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to update shifts.'
      );
    } finally {
      setSavingShift(false);
    }
  };

  const openCorrectionModal = (row: AttendanceRow) => {
    setEditTarget(row);
    setEditStatus(row.log?.status || 'ON_LEAVE');
    setEditClockOut('');
    setEditNote('');
  };

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    const session = getAdminSession();
    if (!session || !editTarget) return;

    setSavingEdit(true);
    setError(null);
    try {
      if (editTarget.log) {
        await apiRequest(`/api/v1/admin/attendance/${editTarget.log.id}`, {
          method: 'PATCH',
          bearerToken: session.accessToken,
          body: {
            status: editStatus,
            clock_out_at: editClockOut
              ? new Date(editClockOut).toISOString()
              : undefined,
            edit_note: editNote.trim(),
          },
        });
      } else {
        await apiRequest('/api/v1/admin/attendance/leave', {
          method: 'POST',
          bearerToken: session.accessToken,
          body: {
            staff_id: editTarget.staff_id,
            date: selectedDate,
            edit_note: editNote.trim() || 'Marked On Leave by Manager',
          },
        });
      }
      setNotice(`Updated attendance for ${editTarget.full_name}.`);
      setEditTarget(null);
      await loadAttendance(selectedDate);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not save attendance adjustment.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Staff Attendance &amp; Shifts
          </h1>
          <p className="text-sm text-slate-500">
            Tablet-enforced clock-in roster, late tracking, leave marking, and
            weekly shifts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5">
            <CalendarDays className="h-4 w-4 text-slate-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-sm font-medium text-slate-800 outline-none"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            isLoading={loading}
            onClick={() => void loadAttendance(selectedDate)}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {error}
        </div>
      )}

      {/* Summary Chips */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Scheduled', val: data?.summary.scheduled ?? 0 },
          { label: 'Present', val: data?.summary.present ?? 0 },
          { label: 'Late', val: data?.summary.late ?? 0 },
          { label: 'Absent', val: data?.summary.absent ?? 0 },
          { label: 'On Leave', val: data?.summary.on_leave ?? 0 },
          {
            label: 'Missed Clock-Out',
            val: data?.summary.missed_clock_out ?? 0,
          },
        ].map((box) => (
          <div
            key={box.label}
            className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
          >
            <p className="text-xs font-medium text-slate-500">{box.label}</p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {box.val}
            </p>
          </div>
        ))}
      </div>

      {/* Staff Attendance Roster Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Staff Member</th>
                <th className="px-4 py-3">Shift Window</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Clock In / Out</th>
                <th className="px-4 py-3">Terminal</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!data?.rows.length ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-sm text-slate-500"
                  >
                    {loading
                      ? 'Loading staff attendance...'
                      : 'No active staff attendance records found for this date.'}
                  </td>
                </tr>
              ) : (
                data.rows.map((row) => (
                  <tr key={row.staff_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {row.full_name}
                      </p>
                      <p className="text-xs text-slate-500">{row.role}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {row.shift ? (
                        row.shift.is_day_off ? (
                          <span className="text-slate-400">Weekly Off</span>
                        ) : (
                          `${minutesToHhMm(row.shift.shift_start_minutes)} – ${minutesToHhMm(row.shift.shift_end_minutes)}`
                        )
                      ) : (
                        <span className="text-slate-400">No shift set</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={statusBadgeVariant(row.effective_status)}
                        >
                          {row.effective_status.replace(/_/g, ' ')}
                        </Badge>
                        {row.log && row.log.minutes_late > 0 && (
                          <span className="text-xs font-semibold text-amber-700">
                            +{row.log.minutes_late}m
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {row.log ? (
                        <div>
                          <p>
                            In:{' '}
                            {new Date(row.log.clock_in_at).toLocaleTimeString(
                              [],
                              { hour: '2-digit', minute: '2-digit' }
                            )}
                          </p>
                          <p>
                            Out:{' '}
                            {row.log.clock_out_at
                              ? new Date(
                                  row.log.clock_out_at
                                ).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : 'Active'}
                          </p>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {row.log?.registered_device?.device_name || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openShiftEditor(row)}
                        >
                          <Clock className="h-3.5 w-3.5" />
                          Shifts
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openCorrectionModal(row)}
                        >
                          {row.log ? (
                            <>
                              <Pencil className="h-3.5 w-3.5" /> Correct
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5" /> Leave
                            </>
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Weekly Shift Roster Editor Modal */}
      <Modal
        open={Boolean(shiftStaff)}
        onClose={() => setShiftStaff(null)}
        title={`Weekly Shifts — ${shiftStaff?.full_name || ''}`}
        subtitle="Configure weekly shift start/end times and weekly off days for late/absent tracking."
        maxWidthClass="sm:max-w-lg"
      >
        <form onSubmit={handleSaveShifts} className="space-y-3">
          <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
            {weekShifts.map((day, idx) => (
              <div
                key={day.day_of_week}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"
              >
                <div className="flex items-center gap-3">
                  <span className="w-10 text-sm font-bold text-slate-800">
                    {day.label}
                  </span>
                  <label className="flex items-center gap-1.5 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={day.is_day_off}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setWeekShifts((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, is_day_off: checked } : row
                          )
                        );
                      }}
                    />
                    Weekly Off
                  </label>
                </div>

                {!day.is_day_off && (
                  <div className="flex items-center gap-2 text-xs">
                    <input
                      type="time"
                      value={day.startTime}
                      onChange={(e) => {
                        const val = e.target.value;
                        setWeekShifts((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, startTime: val } : row
                          )
                        );
                      }}
                      className="rounded-lg border border-slate-300 px-2 py-1"
                    />
                    <span className="text-slate-400">to</span>
                    <input
                      type="time"
                      value={day.endTime}
                      onChange={(e) => {
                        const val = e.target.value;
                        setWeekShifts((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, endTime: val } : row
                          )
                        );
                      }}
                      className="rounded-lg border border-slate-300 px-2 py-1"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShiftStaff(null)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={savingShift}>
              Save Weekly Roster
            </Button>
          </div>
        </form>
      </Modal>

      {/* Correction / Leave Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={
          editTarget?.log
            ? `Correct Attendance — ${editTarget.full_name}`
            : `Mark On Leave — ${editTarget?.full_name || ''}`
        }
      >
        <form onSubmit={handleSaveCorrection} className="space-y-4">
          {editTarget?.log && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Attendance Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="PRESENT">PRESENT</option>
                  <option value="LATE">LATE</option>
                  <option value="ABSENT">ABSENT</option>
                  <option value="ON_LEAVE">ON_LEAVE</option>
                  <option value="MISSED_CLOCK_OUT">MISSED_CLOCK_OUT</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Override Clock-Out Time (optional)
                </label>
                <input
                  type="datetime-local"
                  value={editClockOut}
                  onChange={(e) => setEditClockOut(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Manager Note *
            </label>
            <input
              required
              minLength={2}
              maxLength={240}
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              placeholder="e.g. Approved leave / tablet forgot clock-out"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={savingEdit}>
              {editTarget?.log ? 'Save Correction' : 'Mark On Leave'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
