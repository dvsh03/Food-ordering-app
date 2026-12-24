'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Banknote,
  BellRing,
  Check,
  ChefHat,
  Clock,
  KeyRound,
  RefreshCw,
  ShieldBan,
  TabletSmartphone,
  Volume2,
  X,
} from 'lucide-react';
import {
  AuditReasonCode,
  formatMoney,
  PaymentMethod,
  TableSessionStatus,
} from '@food-platform/shared';
import {
  CashDrawerModal,
  StaffAttendanceModal,
} from '@/components/staff/StaffAttendanceCashModal';
import { ManagerOverrideModal } from '@/components/staff/ManagerOverrideModal';
import {
  StaffTableDetailModal,
  type EmptyTableOption,
} from '@/components/staff/StaffTableDetailModal';
import { Badge, Button, Modal } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import {
  getAdminSession,
  getRegisteredDeviceToken,
  setRegisteredDevice,
} from '@/lib/admin-auth';
import { playOrderChime, unlockAudioChime } from '@/lib/audio';
import { createRealtimeSocket } from '@/lib/socket';

interface DeviceStaffOption {
  id: string;
  full_name: string;
  role: string;
}

interface ActiveStaffSession {
  staffSessionToken: string;
  staff: DeviceStaffOption;
}

interface FloorTableSessionSummary {
  id: string;
  session_label: string;
  status: string;
  final_total_minor: number;
  paid_total_minor: number;
  idle_minutes: number;
  is_idle_warning: boolean;
  pending_service_count: number;
}

interface FloorOverviewResponse {
  floors: Array<{
    id: string;
    name: string;
    tables: Array<{
      id: string;
      table_name: string;
      seat_capacity: number;
      active_sessions: FloorTableSessionSummary[];
    }>;
  }>;
  pending_approval_orders: Array<{
    id: string;
    order_number: string;
    grand_total_minor: number;
    created_at: string;
    items: Array<{
      id: string;
      item_name_snapshot: string;
      quantity: number;
      cooking_note: string | null;
      modifiers: Array<{ id: string; option_name_snapshot: string }>;
    }>;
    table_session?: {
      tables: Array<{ table: { id: string; table_name: string } }>;
    } | null;
  }>;
  pending_counter_takeaways: Array<{
    id: string;
    order_number: string;
    pickup_token: string | null;
    customer_name: string | null;
    customer_phone: string | null;
    grand_total_minor: number;
    items: Array<{
      id: string;
      item_name_snapshot: string;
      quantity: number;
    }>;
  }>;
  pending_cancel_requests: Array<{
    id: string;
    order_number: string;
    cancel_request_reason: string | null;
  }>;
  pending_service_requests: Array<{
    id: string;
    request_type: string;
    table: { id: string; table_name: string };
  }>;
}

const STAFF_SESSION_KEY = 'dineflow_staff_pin_session';

export default function StaffTabletPage() {
  const [deviceToken, setDeviceToken] = useState<string | null>(null);
  const [hasAdmin, setHasAdmin] = useState(false);
  const [staffList, setStaffList] = useState<DeviceStaffOption[]>([]);
  const [activeStaff, setActiveStaff] = useState<ActiveStaffSession | null>(
    null
  );
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [pinLoading, setPinLoading] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  // Overview data
  const [overview, setOverview] = useState<FloorOverviewResponse | null>(null);
  const [floorLoading, setFloorLoading] = useState(true);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [takeawayMethods, setTakeawayMethods] = useState<
    Record<string, PaymentMethod>
  >({});

  // Reject confirmation modal & Table Detail Drawer
  const [rejectTarget, setRejectTarget] = useState<{
    orderId: string;
    label: string;
  } | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null
  );
  const [cancelResolutionTarget, setCancelResolutionTarget] = useState<{
    orderId: string;
    orderNumber: string;
    approve: boolean;
  } | null>(null);
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [cashDrawerOpen, setCashDrawerOpen] = useState(false);

  const prevInboxCountRef = useRef<number>(0);

  useEffect(() => {
    setHasAdmin(Boolean(getAdminSession()));
    const devTok = getRegisteredDeviceToken();
    setDeviceToken(devTok);

    const savedStaff = window.sessionStorage.getItem(STAFF_SESSION_KEY);
    if (savedStaff) {
      try {
        setActiveStaff(JSON.parse(savedStaff) as ActiveStaffSession);
      } catch {
        window.sessionStorage.removeItem(STAFF_SESSION_KEY);
      }
    }
  }, []);

  const loadDeviceStaff = useCallback(async (devTok: string) => {
    try {
      const res = await apiRequest<{ staff: DeviceStaffOption[] }>(
        '/api/v1/auth/device/staff-list',
        { deviceToken: devTok }
      );
      setStaffList(res.staff ?? []);
      if (res.staff?.length) {
        setSelectedStaffId((prev) => prev || res.staff[0].id);
      }
      setPinError(null);
    } catch (err) {
      setPinError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not reach backend API to load staff.'
      );
    }
  }, []);

  useEffect(() => {
    if (deviceToken && staffList.length === 0) {
      void loadDeviceStaff(deviceToken);
    }
  }, [deviceToken, staffList.length, loadDeviceStaff]);

  const fetchOverview = useCallback(async () => {
    if (!activeStaff) return;
    try {
      const res = await apiRequest<FloorOverviewResponse>(
        '/api/v1/staff/floor-overview',
        { bearerToken: activeStaff.staffSessionToken }
      );
      const nextCount =
        res.pending_approval_orders.length +
        res.pending_counter_takeaways.length +
        res.pending_service_requests.length;

      if (nextCount > prevInboxCountRef.current) {
        playOrderChime();
      }
      prevInboxCountRef.current = nextCount;
      setOverview(res);
      setError(null);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        window.sessionStorage.removeItem(STAFF_SESSION_KEY);
        setActiveStaff(null);
      } else if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Could not reach backend API (is apps/api running?).');
      }
    } finally {
      setFloorLoading(false);
    }
  }, [activeStaff]);

  useEffect(() => {
    if (!activeStaff) return;
    void fetchOverview();

    const socket = createRealtimeSocket({
      token: activeStaff.staffSessionToken,
    });
    const refreshAndChime = () => {
      playOrderChime();
      void fetchOverview();
    };

    socket.on('order:approval_needed', refreshAndChime);
    socket.on('table:service_alert', refreshAndChime);
    socket.on('order:cancel_requested', refreshAndChime);
    socket.on('session:updated', () => void fetchOverview());
    socket.on('session:closed', () => void fetchOverview());
    socket.on('kds:item_updated', () => void fetchOverview());

    const pollTimer = setInterval(() => void fetchOverview(), 5000);
    return () => {
      socket.disconnect();
      clearInterval(pollTimer);
    };
  }, [activeStaff, fetchOverview]);

  const handleQuickRegisterTablet = async () => {
    const admin = getAdminSession();
    if (!admin) return;
    setPinLoading(true);
    setPinError(null);
    try {
      const res = await apiRequest<{
        device: { id: string; device_name: string; device_type: string };
        device_token: string;
      }>('/api/v1/auth/device/register', {
        method: 'POST',
        bearerToken: admin.accessToken,
        body: {
          device_name: 'Counter Tablet',
          device_type: 'COUNTER_TABLET',
        },
      });
      setRegisteredDevice(res.device_token, res.device);
      setDeviceToken(res.device_token);
    } catch (err) {
      setPinError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to register counter tablet.'
      );
    } finally {
      setPinLoading(false);
    }
  };

  const handlePinUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deviceToken || !selectedStaffId) return;
    unlockAudioChime();
    setPinLoading(true);
    setPinError(null);

    try {
      const res = await apiRequest<{
        staff_session_token: string;
        staff: DeviceStaffOption;
      }>('/api/v1/auth/staff/pin-switch', {
        method: 'POST',
        deviceToken,
        body: {
          staff_id: selectedStaffId,
          pin: pinInput,
        },
      });

      const sessionObj: ActiveStaffSession = {
        staffSessionToken: res.staff_session_token,
        staff: res.staff,
      };
      window.sessionStorage.setItem(
        STAFF_SESSION_KEY,
        JSON.stringify(sessionObj)
      );
      setActiveStaff(sessionObj);
      setPinInput('');
    } catch (err) {
      setPinError(
        err instanceof ApiClientError ? err.message : 'Incorrect PIN.'
      );
    } finally {
      setPinLoading(false);
    }
  };

  const handleApproveOrder = async (orderId: string) => {
    if (!activeStaff) return;
    setActionBusyId(orderId);
    setError(null);
    try {
      const res = await apiRequest<{ join_code_plain?: string | null }>(
        `/api/v1/staff/orders/${orderId}/approve`,
        {
          method: 'POST',
          bearerToken: activeStaff.staffSessionToken,
        }
      );
      setBanner(
        res.join_code_plain
          ? `Approved & sent to Kitchen! Table Join Code: ${res.join_code_plain}`
          : 'Order approved and sent to Kitchen.'
      );
      await fetchOverview();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Approval failed.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectOrder = async (blockDevice: boolean) => {
    if (!activeStaff || !rejectTarget) return;
    setActionBusyId(rejectTarget.orderId);
    setError(null);
    try {
      await apiRequest(`/api/v1/staff/orders/${rejectTarget.orderId}/reject`, {
        method: 'POST',
        bearerToken: activeStaff.staffSessionToken,
        body: {
          reason: blockDevice
            ? 'Prank order rejected & device blocked'
            : 'Table is empty / invalid request',
          block_device: blockDevice,
        },
      });
      setRejectTarget(null);
      setBanner(
        blockDevice
          ? 'Order rejected and guest device blocked for 24 hours.'
          : 'Order rejected cleanly.'
      );
      await fetchOverview();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Reject failed.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleConfirmTakeaway = async (orderId: string) => {
    if (!activeStaff) return;
    setActionBusyId(orderId);
    setError(null);
    const method = takeawayMethods[orderId] ?? PaymentMethod.CASH;
    try {
      await apiRequest(
        `/api/v1/staff/takeaway/${orderId}/confirm-counter-payment`,
        {
          method: 'POST',
          bearerToken: activeStaff.staffSessionToken,
          body: { method },
        }
      );
      setBanner(`Takeaway payment (${method}) confirmed & sent to Kitchen!`);
      await fetchOverview();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not confirm takeaway payment.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleAttendService = async (requestId: string) => {
    if (!activeStaff) return;
    setActionBusyId(requestId);
    try {
      await apiRequest(`/api/v1/staff/service-requests/${requestId}/attend`, {
        method: 'PATCH',
        bearerToken: activeStaff.staffSessionToken,
      });
      await fetchOverview();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not mark service alert resolved.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const emptyTableOptions: EmptyTableOption[] = (overview?.floors ?? []).flatMap(
    (f) =>
      f.tables
        .filter((t) => t.active_sessions.length === 0)
        .map((t) => ({ id: t.id, table_name: t.table_name, floor_name: f.name }))
  );

  if (!deviceToken) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <TabletSmartphone className="mx-auto h-10 w-10 text-brand" />
          <h1 className="mt-3 text-xl font-bold text-slate-900">
            Counter Tablet Not Registered
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            For security and attendance tracking, register this browser once as
            a store Counter Tablet.
          </p>
          {pinError && (
            <p className="mt-3 text-xs text-rose-600">{pinError}</p>
          )}
          <div className="mt-5 flex flex-col gap-2.5">
            {hasAdmin && (
              <Button onClick={handleQuickRegisterTablet} isLoading={pinLoading}>
                Quick-Register This Browser Now
              </Button>
            )}
            <Link href="/admin/settings">
              <Button variant="outline" fullWidth>
                Open Admin Settings → Devices
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!activeStaff) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4 py-8">
        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-6 w-6 text-brand" />
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Staff PIN Unlock
              </h1>
              <p className="text-xs text-slate-500">
                Select your name and enter your 4-digit PIN (enables audio
                chimes).
              </p>
            </div>
          </div>

          {pinError && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {pinError}
            </div>
          )}

          <form onSubmit={handlePinUnlock} className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {staffList.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setSelectedStaffId(member.id)}
                  className={[
                    'rounded-xl border px-3 py-2.5 text-left transition-colors',
                    selectedStaffId === member.id
                      ? 'border-brand bg-brand-soft'
                      : 'border-slate-200 bg-white hover:bg-slate-50',
                  ].join(' ')}
                >
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {member.full_name}
                  </p>
                  <p className="text-[11px] text-slate-500">{member.role}</p>
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                4-Digit Terminal PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pinInput}
                onChange={(e) =>
                  setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder="••••"
                className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 text-center font-mono text-2xl tracking-[0.5em] outline-none focus:border-brand"
              />
            </div>

            <Button
              type="submit"
              fullWidth
              size="lg"
              isLoading={pinLoading}
              disabled={!selectedStaffId || pinInput.length !== 4}
            >
              Unlock Counter &amp; Enable Sound
            </Button>

            <Button
              type="button"
              variant="outline"
              fullWidth
              onClick={() => setAttendanceOpen(true)}
            >
              <Clock className="h-4 w-4" />
              Staff Attendance (Clock In / Out)
            </Button>
          </form>
        </div>

        <StaffAttendanceModal
          open={attendanceOpen}
          onClose={() => setAttendanceOpen(false)}
          deviceToken={deviceToken}
          staffList={staffList}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Staff Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Badge variant="brand">Counter Tablet</Badge>
            <span className="text-sm font-bold text-slate-900">
              {activeStaff.staff.full_name}
            </span>
            <span className="hidden items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 sm:inline-flex">
              <Volume2 className="h-3.5 w-3.5" /> Chimes Active
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              aria-label="Refresh floor overview"
              title="Refresh floor overview"
              onClick={() => void fetchOverview()}
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAttendanceOpen(true)}
            >
              <Clock className="h-4 w-4" />
              Clock In / Out
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCashDrawerOpen(true)}
            >
              <Banknote className="h-4 w-4" />
              Cash Drawer
            </Button>
            <Link href="/kds">
              <Button variant="outline" size="sm">
                <ChefHat className="h-4 w-4" />
                Kitchen KDS
              </Button>
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                window.sessionStorage.removeItem(STAFF_SESSION_KEY);
                setActiveStaff(null);
              }}
            >
              Switch Staff PIN
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
        {banner && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            {banner}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* Approval & Counter Inbox */}
        <section className="grid gap-4 lg:grid-cols-2">
          {/* Pending First-Time Table Approvals */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <BellRing className="h-5 w-5 text-amber-500" />
                <h2 className="text-base font-bold text-slate-900">
                  Table Approval Requests (Anti-Prank Gate)
                </h2>
              </div>
              <Badge
                variant={
                  overview?.pending_approval_orders.length
                    ? 'warning'
                    : 'neutral'
                }
              >
                {overview?.pending_approval_orders.length ?? 0} Waiting
              </Badge>
            </div>

            <div className="mt-4 space-y-3">
              {!overview?.pending_approval_orders.length ? (
                <p className="text-sm text-slate-500">
                  No pending QR requests right now.
                </p>
              ) : (
                overview.pending_approval_orders.map((order) => {
                  const tblName =
                    order.table_session?.tables
                      .map((t) => t.table.table_name)
                      .join(' + ') || 'Table';

                  return (
                    <div
                      key={order.id}
                      className="rounded-xl border-2 border-amber-300 bg-amber-50/40 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-base font-extrabold text-slate-900">
                          {tblName} · {order.order_number}
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          {formatMoney(order.grand_total_minor, 'INR')}
                        </span>
                      </div>

                      <ul className="mt-2 space-y-1 text-sm text-slate-700">
                        {order.items.map((item) => (
                          <li key={item.id}>
                            <strong>{item.quantity}x</strong>{' '}
                            {item.item_name_snapshot}
                            {item.modifiers.length > 0 && (
                              <span className="text-xs text-slate-500">
                                {' '}
                                (
                                {item.modifiers
                                  .map((m) => m.option_name_snapshot)
                                  .join(', ')}
                                )
                              </span>
                            )}
                            {item.cooking_note && (
                              <span className="ml-1 rounded bg-amber-200 px-1.5 py-0.5 text-xs font-semibold text-amber-950">
                                {item.cooking_note}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          isLoading={actionBusyId === order.id}
                          onClick={() => handleApproveOrder(order.id)}
                        >
                          <Check className="h-4 w-4" />
                          Approve &amp; Send to Kitchen
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={actionBusyId === order.id}
                          onClick={() =>
                            setRejectTarget({
                              orderId: order.id,
                              label: `${tblName} (${order.order_number})`,
                            })
                          }
                        >
                          <X className="h-4 w-4" />
                          Reject
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Pending Takeaway Counter Payments */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Takeaway Counter Payments
              </h2>
              <Badge
                variant={
                  overview?.pending_counter_takeaways.length ? 'info' : 'neutral'
                }
              >
                {overview?.pending_counter_takeaways.length ?? 0} Waiting
              </Badge>
            </div>

            <div className="mt-4 space-y-3">
              {!overview?.pending_counter_takeaways.length ? (
                <p className="text-sm text-slate-500">
                  No unpaid takeaway tokens waiting at counter.
                </p>
              ) : (
                overview.pending_counter_takeaways.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-xl border border-sky-200 bg-sky-50/40 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-mono text-base font-extrabold text-sky-900">
                          {order.pickup_token || order.order_number}
                        </span>
                        <p className="text-xs text-slate-600">
                          {order.customer_name} · {order.customer_phone}
                        </p>
                      </div>
                      <span className="text-sm font-bold text-slate-900">
                        {formatMoney(order.grand_total_minor, 'INR')}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <select
                        value={takeawayMethods[order.id] ?? PaymentMethod.CASH}
                        onChange={(e) =>
                          setTakeawayMethods((prev) => ({
                            ...prev,
                            [order.id]: e.target.value as PaymentMethod,
                          }))
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                      >
                        <option value={PaymentMethod.CASH}>Cash</option>
                        <option value={PaymentMethod.UPI_COUNTER_QR}>
                          Counter UPI QR
                        </option>
                        <option value={PaymentMethod.CARD_POS_MACHINE}>
                          Card Machine
                        </option>
                      </select>
                      <Button
                        size="sm"
                        isLoading={actionBusyId === order.id}
                        onClick={() => handleConfirmTakeaway(order.id)}
                      >
                        Confirm Paid &amp; Fire to Kitchen
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Guest Cancellation Requests (Post-Kitchen Check) */}
        {(overview?.pending_cancel_requests.length ?? 0) > 0 && (
          <section className="rounded-2xl border border-rose-200 bg-rose-50 p-4 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wide text-rose-900">
              Cooking Cancellation Requests (
              {overview?.pending_cancel_requests.length})
            </h2>
            <div className="mt-3 flex flex-wrap gap-3">
              {overview?.pending_cancel_requests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-300 bg-white px-3.5 py-2.5 text-sm shadow-sm"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      Order {req.order_number}
                    </p>
                    <p className="text-xs text-slate-600">
                      {req.cancel_request_reason || 'Customer requested cancel'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        setCancelResolutionTarget({
                          orderId: req.id,
                          orderNumber: req.order_number,
                          approve: true,
                        })
                      }
                    >
                      Approve Cancel
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setCancelResolutionTarget({
                          orderId: req.id,
                          orderNumber: req.order_number,
                          approve: false,
                        })
                      }
                    >
                      Decline
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Guest Service Requests (Call Waiter / Water / Bring Bill) */}
        {(overview?.pending_service_requests.length ?? 0) > 0 && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wide text-amber-900">
              Guest Service Requests ({overview?.pending_service_requests.length})
            </h2>
            <div className="mt-3 flex flex-wrap gap-3">
              {overview?.pending_service_requests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center gap-3 rounded-xl border border-amber-300 bg-white px-3.5 py-2.5 text-sm shadow-sm"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {req.table.table_name}
                    </p>
                    <p className="text-xs text-slate-600">
                      {req.request_type.replace('_', ' ')}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    isLoading={actionBusyId === req.id}
                    onClick={() => handleAttendService(req.id)}
                  >
                    Done
                  </Button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Live Floor Plan Grid */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Live Floor Plan</h2>
          {floorLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              Loading floor layout...
            </div>
          ) : !overview?.floors.length ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              {error
                ? 'Floor layout unavailable while API is offline.'
                : 'No floor zones or tables configured yet.'}
            </div>
          ) : (
            overview.floors.map((floor) => (
              <div key={floor.id} className="space-y-2.5">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  {floor.name}
                </h3>
                <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {floor.tables.map((tbl) => {
                    const session = tbl.active_sessions[0];
                    const isPending =
                      session?.status === TableSessionStatus.PENDING_OPEN;
                    const isOpen = session?.status === TableSessionStatus.OPEN;
                    const isPaying =
                      session?.status ===
                      TableSessionStatus.PAYMENT_IN_PROGRESS;

                    return (
                      <div
                        key={tbl.id}
                        role={
                          isOpen || isPaying ? 'button' : undefined
                        }
                        tabIndex={isOpen || isPaying ? 0 : undefined}
                        onClick={() => {
                          if (session && (isOpen || isPaying)) {
                            setSelectedSessionId(session.id);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (
                            (e.key === 'Enter' || e.key === ' ') &&
                            session &&
                            (isOpen || isPaying)
                          ) {
                            setSelectedSessionId(session.id);
                          }
                        }}
                        className={[
                          'rounded-2xl border p-4 shadow-sm transition-shadow',
                          isOpen || isPaying
                            ? 'cursor-pointer hover:shadow-md'
                            : '',
                          isPending
                            ? 'border-amber-400 bg-amber-50'
                            : isPaying
                              ? 'border-sky-400 bg-sky-50'
                              : isOpen
                                ? 'border-emerald-300 bg-white'
                                : 'border-slate-200 bg-white',
                        ].join(' ')}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900">
                            {tbl.table_name}
                          </span>
                          <Badge
                            variant={
                              isPending
                                ? 'warning'
                                : isPaying
                                  ? 'info'
                                  : isOpen
                                    ? 'success'
                                    : 'neutral'
                            }
                          >
                            {isPending
                              ? 'Needs Approval'
                              : isPaying
                                ? 'Paying'
                                : isOpen
                                  ? 'Open'
                                  : 'Empty'}
                          </Badge>
                        </div>

                        {session ? (
                          <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                            <p className="text-base font-bold text-slate-900">
                              {formatMoney(session.final_total_minor, 'INR')}
                            </p>
                            <p>Idle: {session.idle_minutes}m</p>
                            {session.is_idle_warning && (
                              <Badge variant="warning">Idle 90m+</Badge>
                            )}
                            {session.pending_service_count > 0 && (
                              <Badge variant="danger">
                                {session.pending_service_count} Guest Alert
                              </Badge>
                            )}
                          </div>
                        ) : (
                          <p className="mt-3 text-xs text-slate-400">
                            {tbl.seat_capacity} seats · Available
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </section>
      </main>

      {/* Reject Confirmation Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject ${rejectTarget?.label ?? 'Order'}?`}
        subtitle="Choose whether to reject once or also block this phone from submitting prank orders for 24 hours."
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setRejectTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            isLoading={Boolean(actionBusyId)}
            onClick={() => handleRejectOrder(false)}
          >
            Reject (Table Empty)
          </Button>
          <Button
            variant="danger"
            isLoading={Boolean(actionBusyId)}
            onClick={() => handleRejectOrder(true)}
          >
            <ShieldBan className="h-4 w-4" />
            Reject + Block Device (24h)
          </Button>
        </div>
      </Modal>

      {/* Open Table Detail Drawer (Verbal Order, Move, Merge, Billing & Voids) */}
      <StaffTableDetailModal
        sessionId={selectedSessionId}
        staffSessionToken={activeStaff.staffSessionToken}
        emptyTables={emptyTableOptions}
        onClose={() => setSelectedSessionId(null)}
        onChanged={(msg) => {
          setBanner(msg);
          void fetchOverview();
        }}
      />

      <ManagerOverrideModal
        open={Boolean(cancelResolutionTarget)}
        title={
          cancelResolutionTarget?.approve
            ? `Approve Cancel for ${cancelResolutionTarget.orderNumber}`
            : `Decline Cancel for ${cancelResolutionTarget?.orderNumber}`
        }
        subtitle="Check with the Kitchen chef whether food has hit the pan yet before authorizing."
        staffToken={activeStaff.staffSessionToken}
        allowedReasons={[
          AuditReasonCode.WRONG_ENTRY,
          AuditReasonCode.QUALITY_ISSUE,
          AuditReasonCode.OTHER,
        ]}
        onClose={() => setCancelResolutionTarget(null)}
        onAuthorized={async ({ overrideToken, reasonNote }) => {
          if (!cancelResolutionTarget) return;
          await apiRequest(
            `/api/v1/staff/orders/${cancelResolutionTarget.orderId}/cancel-request/resolve`,
            {
              method: 'POST',
              bearerToken: activeStaff.staffSessionToken,
              overrideToken,
              body: {
                approve: cancelResolutionTarget.approve,
                reason_note: reasonNote || null,
              },
            }
          );
          setBanner(
            cancelResolutionTarget.approve
              ? `Cancelled ${cancelResolutionTarget.orderNumber} (Audit Logged).`
              : `Declined cancel request for ${cancelResolutionTarget.orderNumber}.`
          );
          await fetchOverview();
        }}
      />
      <StaffAttendanceModal
        open={attendanceOpen}
        onClose={() => setAttendanceOpen(false)}
        deviceToken={deviceToken}
        staffList={staffList}
      />

      <CashDrawerModal
        open={cashDrawerOpen}
        onClose={() => setCashDrawerOpen(false)}
        staffSessionToken={activeStaff.staffSessionToken}
        onChanged={(msg) => {
          setBanner(msg);
          void fetchOverview();
        }}
      />
    </div>
  );
}
