'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, Clock, LogIn, LogOut, RefreshCw } from 'lucide-react';
import { formatMoney } from '@food-platform/shared';
import { Badge, Button, Modal } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';

interface StaffOption {
  id: string;
  full_name: string;
  role: string;
}

interface CashDrawerMovement {
  id: string;
  movement_type: 'PAY_IN' | 'PETTY_CASH_PAY_OUT';
  amount_minor: number;
  reason: string;
  created_at: string;
}

interface CashDrawerShift {
  id: string;
  opened_at: string;
  closed_at: string | null;
  opening_float_minor: number;
  expected_cash_minor?: number | null;
  actual_counted_cash_minor?: number | null;
  variance_minor?: number | null;
  status: string;
  opened_by_staff?: { id: string; full_name: string } | null;
  movements?: CashDrawerMovement[];
}

interface CashDrawerSummary {
  cash_sales_minor: number;
  cash_refunds_minor: number;
  pay_ins_minor: number;
  pay_outs_minor: number;
  expected_cash_minor: number;
}

export function StaffAttendanceModal({
  open,
  onClose,
  deviceToken,
  staffList,
}: {
  open: boolean;
  onClose: () => void;
  deviceToken: string | null;
  staffList: StaffOption[];
}) {
  const [staffId, setStaffId] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && staffList.length > 0) {
      setStaffId((prev) => prev || staffList[0].id);
      setResultMsg(null);
      setError(null);
      setPin('');
    }
  }, [open, staffList]);

  const submitAttendance = async (action: 'clock-in' | 'clock-out') => {
    setBusy(true);
    setError(null);
    setResultMsg(null);
    try {
      const res = await apiRequest<{
        attendance: { status: string; minutes_late: number; clock_in_at: string; clock_out_at?: string | null };
        staff: { full_name: string };
      }>(`/api/v1/attendance/${action}`, {
        method: 'POST',
        deviceToken: deviceToken || undefined,
        body: { staff_id: staffId, pin },
      });

      if (action === 'clock-in') {
        const lateSuffix =
          res.attendance.minutes_late > 0
            ? ` (${res.attendance.minutes_late}m late)`
            : ' (On Time)';
        setResultMsg(
          `${res.staff.full_name} clocked IN — Status: ${res.attendance.status}${lateSuffix}`
        );
      } else {
        setResultMsg(`${res.staff.full_name} clocked OUT cleanly.`);
      }
      setPin('');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not record attendance.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Counter Tablet Staff Attendance"
      subtitle="Clock-In and Clock-Out require a registered Counter Tablet and personal 4-digit PIN."
    >
      <div className="space-y-4">
        {!deviceToken && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            No Counter Tablet token found on this browser (personal phones get
            403 Forbidden). Pair this browser in Admin Settings first.
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Staff Member
          </label>
          <select
            value={staffId}
            onChange={(e) => setStaffId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            {staffList.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name} ({m.role})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            4-Digit Staff PIN
          </label>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) =>
              setPin(e.target.value.replace(/\D/g, '').slice(0, 4))
            }
            placeholder="••••"
            className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center font-mono text-xl tracking-[0.5em]"
          />
        </div>

        {resultMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
            {resultMsg}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            className="flex-1"
            isLoading={busy}
            disabled={!staffId || pin.length !== 4}
            onClick={() => void submitAttendance('clock-in')}
          >
            <LogIn className="h-4 w-4" />
            Clock In
          </Button>
          <Button
            variant="secondary"
            className="flex-1"
            isLoading={busy}
            disabled={!staffId || pin.length !== 4}
            onClick={() => void submitAttendance('clock-out')}
          >
            <LogOut className="h-4 w-4" />
            Clock Out
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function CashDrawerModal({
  open,
  onClose,
  staffSessionToken,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  staffSessionToken: string;
  onChanged: (msg: string) => void;
}) {
  const [shift, setShift] = useState<CashDrawerShift | null>(null);
  const [summary, setSummary] = useState<CashDrawerSummary | null>(null);
  const [closedReport, setClosedReport] = useState<{
    shift: CashDrawerShift;
    summary: CashDrawerSummary;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [openingFloatRs, setOpeningFloatRs] = useState('1000');
  const [moveType, setMoveType] = useState<'PAY_IN' | 'PETTY_CASH_PAY_OUT'>(
    'PETTY_CASH_PAY_OUT'
  );
  const [moveAmountRs, setMoveAmountRs] = useState('');
  const [moveReason, setMoveReason] = useState('');
  const [countedCashRs, setCountedCashRs] = useState('');

  const loadDrawer = useCallback(async () => {
    if (!open || !staffSessionToken) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        shift: CashDrawerShift | null;
        summary: CashDrawerSummary | null;
      }>('/api/v1/cash-drawer/current', {
        bearerToken: staffSessionToken,
      });
      setShift(res.shift);
      setSummary(res.summary);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not load cash drawer state.'
      );
    } finally {
      setLoading(false);
    }
  }, [open, staffSessionToken]);

  useEffect(() => {
    if (open) {
      setClosedReport(null);
      void loadDrawer();
    }
  }, [open, loadDrawer]);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const floatMinor = Math.max(0, Math.round(Number(openingFloatRs) * 100));
      await apiRequest('/api/v1/cash-drawer/open', {
        method: 'POST',
        bearerToken: staffSessionToken,
        body: { opening_float_minor: floatMinor },
      });
      onChanged('Opened cash drawer shift.');
      await loadDrawer();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to open drawer.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const amountMinor = Math.round(Number(moveAmountRs) * 100);
      await apiRequest('/api/v1/cash-drawer/movement', {
        method: 'POST',
        bearerToken: staffSessionToken,
        body: {
          movement_type: moveType,
          amount_minor: amountMinor,
          reason: moveReason.trim(),
        },
      });
      setMoveAmountRs('');
      setMoveReason('');
      onChanged('Recorded cash drawer movement.');
      await loadDrawer();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not record movement.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const countedMinor = Math.max(
        0,
        Math.round(Number(countedCashRs) * 100)
      );
      const res = await apiRequest<{
        shift: CashDrawerShift;
        summary: CashDrawerSummary;
      }>('/api/v1/cash-drawer/close', {
        method: 'POST',
        bearerToken: staffSessionToken,
        body: { actual_counted_cash_minor: countedMinor },
      });
      setClosedReport(res);
      setShift(null);
      setSummary(null);
      setCountedCashRs('');
      onChanged('Closed cash drawer shift and computed variance.');
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Could not close drawer.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cash Drawer Shift & Reconciliation"
      subtitle="Track opening float, petty cash pay-outs, cash sales, and end-of-shift cash count variance."
      maxWidthClass="sm:max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Banknote className="h-4 w-4 text-brand" />
            <span>
              {shift ? 'Shift Open' : closedReport ? 'Shift Closed' : 'No Active Shift'}
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            isLoading={loading}
            onClick={() => void loadDrawer()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        {closedReport && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 space-y-1.5">
            <p className="text-sm font-bold">Shift Closing Summary</p>
            <p>
              Expected Cash:{' '}
              <strong>
                {formatMoney(closedReport.summary.expected_cash_minor, 'INR')}
              </strong>
            </p>
            <p>
              Actual Counted Cash:{' '}
              <strong>
                {formatMoney(
                  closedReport.shift.actual_counted_cash_minor ?? 0,
                  'INR'
                )}
              </strong>
            </p>
            <p>
              Cash Variance:{' '}
              <strong
                className={
                  (closedReport.shift.variance_minor ?? 0) === 0
                    ? 'text-emerald-700'
                    : 'text-rose-700'
                }
              >
                {formatMoney(closedReport.shift.variance_minor ?? 0, 'INR')}
              </strong>
            </p>
          </div>
        )}

        {!shift ? (
          <form
            onSubmit={handleOpenShift}
            className="space-y-3 rounded-2xl border border-slate-200 p-4"
          >
            <p className="text-sm font-bold text-slate-900">
              Open Cash Drawer Shift
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Opening Float (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={openingFloatRs}
                onChange={(e) => setOpeningFloatRs(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <Button type="submit" fullWidth isLoading={busy}>
              Open Cash Drawer
            </Button>
          </form>
        ) : (
          <>
            {summary && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {[
                  {
                    label: 'Opening Float',
                    val: shift.opening_float_minor,
                  },
                  { label: 'Cash Sales', val: summary.cash_sales_minor },
                  { label: 'Cash Refunds', val: -summary.cash_refunds_minor },
                  { label: 'Pay-Ins', val: summary.pay_ins_minor },
                  { label: 'Petty Pay-Outs', val: -summary.pay_outs_minor },
                  {
                    label: 'Expected Cash',
                    val: summary.expected_cash_minor,
                    highlight: true,
                  },
                ].map((c) => (
                  <div
                    key={c.label}
                    className={[
                      'rounded-xl border p-2.5',
                      c.highlight
                        ? 'border-brand/40 bg-brand-soft'
                        : 'border-slate-200 bg-slate-50',
                    ].join(' ')}
                  >
                    <p className="text-[11px] font-medium text-slate-500">
                      {c.label}
                    </p>
                    <p className="text-sm font-extrabold text-slate-900">
                      {formatMoney(c.val, 'INR')}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleMovement}
              className="space-y-2.5 rounded-2xl border border-slate-200 p-4"
            >
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Record Pay-In / Petty Cash Pay-Out
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  value={moveType}
                  onChange={(e) =>
                    setMoveType(
                      e.target.value as 'PAY_IN' | 'PETTY_CASH_PAY_OUT'
                    )
                  }
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="PETTY_CASH_PAY_OUT">Petty Cash Pay-Out</option>
                  <option value="PAY_IN">Cash Pay-In</option>
                </select>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  placeholder="Amount (₹)"
                  value={moveAmountRs}
                  onChange={(e) => setMoveAmountRs(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <input
                type="text"
                required
                minLength={2}
                placeholder="Reason (e.g. Bought ice bags / Extra change float)"
                value={moveReason}
                onChange={(e) => setMoveReason(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <Button
                type="submit"
                variant="outline"
                size="sm"
                isLoading={busy}
              >
                Save Cash Movement
              </Button>
            </form>

            {shift.movements?.length ? (
              <div className="max-h-32 space-y-1 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs">
                {shift.movements.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="truncate text-slate-700">
                      <Badge
                        variant={
                          m.movement_type === 'PAY_IN' ? 'success' : 'warning'
                        }
                      >
                        {m.movement_type === 'PAY_IN' ? 'IN' : 'OUT'}
                      </Badge>{' '}
                      {m.reason}
                    </span>
                    <span className="shrink-0 font-bold text-slate-900">
                      {formatMoney(m.amount_minor, 'INR')}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            <form
              onSubmit={handleCloseShift}
              className="space-y-2.5 rounded-2xl border border-rose-200 bg-rose-50/40 p-4"
            >
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-rose-800">
                <Clock className="h-3.5 w-3.5" /> Close Shift &amp; Count Cash
              </div>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                placeholder="Actual Counted Cash in Drawer (₹)"
                value={countedCashRs}
                onChange={(e) => setCountedCashRs(e.target.value)}
                className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm"
              />
              <Button type="submit" variant="danger" fullWidth isLoading={busy}>
                Close Drawer Shift &amp; Calculate Variance
              </Button>
            </form>
          </>
        )}
      </div>
    </Modal>
  );
}
