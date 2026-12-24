'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  CreditCard,
  Droplets,
  Plus,
  Receipt,
  RefreshCw,
  Star,
  Timer,
  Users,
  XCircle,
} from 'lucide-react';
import {
  ApiErrorCode,
  formatMoney,
  OrderStatus,
  ServiceRequestType,
  TableSessionStatus,
} from '@food-platform/shared';
import { Badge, Button, Modal } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { getOrCreateGuestDeviceToken } from '@/lib/device';
import { createRealtimeSocket } from '@/lib/socket';

interface OrderItemModifierSnapshot {
  id: string;
  option_name_snapshot: string;
  price_delta_snapshot_minor: number;
}

interface OrderItemSnapshot {
  id: string;
  item_name_snapshot: string;
  quantity: number;
  cooking_note: string | null;
  kitchen_status: string;
  line_total_minor: number;
  modifiers: OrderItemModifierSnapshot[];
}

export interface TrackedOrder {
  id: string;
  order_number: string;
  order_type: string;
  round_number: number | null;
  pickup_token: string | null;
  status: string;
  cancel_request_status?: string;
  grand_total_minor: number;
  undo_deadline_at: string | null;
  created_at: string;
  items: OrderItemSnapshot[];
  invoices?: Array<{ id: string; invoice_number: string }>;
}

interface SessionHubPayload {
  session: {
    id: string;
    session_label: string;
    status: string;
    join_code_plain: string | null;
    subtotal_minor: number;
    discount_minor: number;
    tax_total_minor: number;
    final_total_minor: number;
    paid_total_minor: number;
    remaining_balance_minor: number;
    restaurant: {
      id: string;
      name: string;
      currency_code: string;
    };
    tables: Array<{ id: string; table_name: string; floor_name: string }>;
    orders: TrackedOrder[];
    pending_service_requests?: Array<{
      id: string;
      request_type: string;
      requested_at: string;
    }>;
    latest_invoice?: {
      id: string;
      invoice_number: string;
      grand_total_minor: number;
      issued_at: string;
    } | null;
  };
}

const ORDER_STATUS_META: Record<
  string,
  { label: string; variant: 'neutral' | 'warning' | 'info' | 'success' | 'danger' | 'brand' }
> = {
  AWAITING_PAYMENT: { label: 'Awaiting Online Payment', variant: 'warning' },
  AWAITING_COUNTER_PAYMENT: {
    label: 'Pay at Counter to Start Cooking',
    variant: 'warning',
  },
  WAITING_CONFIRMATION: {
    label: 'Waiting Staff Confirmation',
    variant: 'warning',
  },
  SENT_TO_KITCHEN: { label: 'Sent to Kitchen', variant: 'info' },
  COOKING: { label: 'Cooking Now', variant: 'brand' },
  READY: { label: 'Ready!', variant: 'success' },
  SERVED_OR_PICKED_UP: { label: 'Served / Completed', variant: 'success' },
  CANCELLED: { label: 'Cancelled', variant: 'danger' },
  REJECTED: { label: 'Rejected by Staff', variant: 'danger' },
};

function computeUndoSecondsLeft(deadlineIso: string | null, nowMs: number): number {
  if (!deadlineIso) return 0;
  const diff = Math.ceil((new Date(deadlineIso).getTime() - nowMs) / 1000);
  return Math.max(0, diff);
}

export function DineInSessionTracker({
  sessionId,
  guestSessionToken,
  onOrderMore,
  onSessionClosed,
}: {
  sessionId: string;
  guestSessionToken: string;
  onOrderMore: () => void;
  onSessionClosed: () => void;
}) {
  const [data, setData] = useState<SessionHubPayload['session'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [serviceBusy, setServiceBusy] = useState(false);
  const [serviceCooldownUntil, setServiceCooldownUntil] = useState<number>(0);
  const [serviceNotice, setServiceNotice] = useState<string | null>(null);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [splitPeople, setSplitPeople] = useState(2);
  const [onlineTestOrderId, setOnlineTestOrderId] = useState<string | null>(null);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [receiptContact, setReceiptContact] = useState('');
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const fetchHub = useCallback(async () => {
    try {
      const res = await apiRequest<SessionHubPayload>(
        `/api/v1/sessions/${sessionId}`,
        { guestToken: guestSessionToken }
      );
      setData(res.session);
      setError(null);
      if (
        res.session.status === TableSessionStatus.REJECTED_CLOSED ||
        res.session.status === TableSessionStatus.WRITE_OFF_CLOSED
      ) {
        onSessionClosed();
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [sessionId, guestSessionToken, onSessionClosed]);

  useEffect(() => {
    fetchHub();
    const socket = createRealtimeSocket({ token: guestSessionToken });
    socket.on('session:updated', fetchHub);
    socket.on('kds:item_updated', fetchHub);
    socket.on('session:closed', fetchHub);

    const pollTimer = setInterval(fetchHub, 5000);
    const clockTimer = setInterval(() => setNowMs(Date.now()), 1000);

    return () => {
      socket.disconnect();
      clearInterval(pollTimer);
      clearInterval(clockTimer);
    };
  }, [fetchHub, guestSessionToken]);

  const handleCancelOrder = async (order: TrackedOrder) => {
    const deviceToken = getOrCreateGuestDeviceToken();
    setCancellingId(order.id);
    setError(null);
    try {
      await apiRequest(`/api/v1/orders/${order.id}/cancel`, {
        method: 'POST',
        body: {
          device_token: deviceToken,
          reason: 'Customer cancelled from table hub',
        },
      });
      await fetchHub();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to cancel order.'
      );
    } finally {
      setCancellingId(null);
    }
  };

  const handleServiceRequest = async (
    requestType: ServiceRequestType
  ) => {
    setServiceBusy(true);
    setError(null);
    setServiceNotice(null);
    try {
      await apiRequest(`/api/v1/sessions/${sessionId}/service-request`, {
        method: 'POST',
        guestToken: guestSessionToken,
        body: { request_type: requestType },
      });
      setServiceCooldownUntil(Date.now() + 60 * 1000);
      setServiceNotice('Waiter notified! Someone will be right with you.');
      await fetchHub();
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        err.code === ApiErrorCode.COOLDOWN_ACTIVE
      ) {
        const secs =
          (err.details as { retry_after_seconds?: number } | undefined)
            ?.retry_after_seconds ?? 60;
        setServiceCooldownUntil(Date.now() + secs * 1000);
      }
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to send request.'
      );
    } finally {
      setServiceBusy(false);
    }
  };

  const handleStartPayment = async (paymentMode: 'COUNTER' | 'ONLINE') => {
    setPayBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{
        gateway_order?: { gateway_order_id: string } | null;
      }>(`/api/v1/billing/sessions/${sessionId}/start-payment`, {
        method: 'POST',
        guestToken: guestSessionToken,
        body: { payment_mode: paymentMode },
      });

      if (paymentMode === 'COUNTER') {
        try {
          await apiRequest(`/api/v1/sessions/${sessionId}/service-request`, {
            method: 'POST',
            guestToken: guestSessionToken,
            body: { request_type: ServiceRequestType.BRING_BILL },
          });
        } catch {
          // Cooldown may apply if Bring Bill was recently tapped; session is still locked cleanly.
        }
        setServiceNotice(
          'Bill locked! A waiter is on the way to collect your payment.'
        );
      } else if (res.gateway_order?.gateway_order_id) {
        setOnlineTestOrderId(res.gateway_order.gateway_order_id);
      }
      await fetchHub();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not start payment.'
      );
    } finally {
      setPayBusy(false);
    }
  };

  const handleCancelPaymentLock = async () => {
    setPayBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/v1/billing/sessions/${sessionId}/cancel-payment`, {
        method: 'POST',
        guestToken: guestSessionToken,
      });
      setOnlineTestOrderId(null);
      setPayModalOpen(false);
      await fetchHub();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not unlock table session.'
      );
    } finally {
      setPayBusy(false);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.latest_invoice) return;
    setPayBusy(true);
    setError(null);
    try {
      await apiRequest(
        `/api/v1/public/invoices/${data.latest_invoice.id}/feedback`,
        {
          method: 'POST',
          body: {
            stars: ratingStars,
            comment: ratingComment.trim() || null,
            customer_contact_for_receipt: receiptContact.trim() || null,
          },
        }
      );
      setRatingSubmitted(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Could not save rating.'
      );
    } finally {
      setPayBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 text-center text-sm text-slate-500">
        Loading your table hub...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
          {error || 'Could not load table session.'}
        </div>
        <Button className="mt-4" onClick={onOrderMore}>
          Back to Menu
        </Button>
      </div>
    );
  }

  const currency = data.restaurant.currency_code || 'INR';
  const tableLabel = data.tables.map((t) => t.table_name).join(' + ') || 'Table';

  if (data.status === TableSessionStatus.PAID_CLOSED) {
    return (
      <div className="mx-auto max-w-xl space-y-5 px-4 py-8">
        <div className="rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-sm">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
          <h1 className="mt-3 text-2xl font-bold text-slate-900">
            Payment Complete — Thank You!
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {data.restaurant.name} · {tableLabel}
          </p>
          {data.latest_invoice && (
            <div className="mt-4 inline-block rounded-xl bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800">
              Invoice {data.latest_invoice.invoice_number} ·{' '}
              {formatMoney(data.latest_invoice.grand_total_minor, currency)}
            </div>
          )}
        </div>

        {data.latest_invoice && !ratingSubmitted ? (
          <form
            onSubmit={handleSubmitFeedback}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h2 className="text-base font-bold text-slate-900">
              How was your meal?
            </h2>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRatingStars(star)}
                  aria-label={`Rate ${star} stars`}
                  className="p-1"
                >
                  <Star
                    className={[
                      'h-7 w-7',
                      star <= ratingStars
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300',
                    ].join(' ')}
                  />
                </button>
              ))}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Email or Phone for Digital Receipt (Optional)
              </label>
              <input
                type="text"
                value={receiptContact}
                onChange={(e) => setReceiptContact(e.target.value)}
                placeholder="you@example.com or 9876543210"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Quick Comment (Optional)
              </label>
              <textarea
                rows={2}
                value={ratingComment}
                onChange={(e) => setRatingComment(e.target.value)}
                placeholder="Great food and quick service!"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-between gap-2">
              <Button variant="ghost" onClick={onSessionClosed}>
                Skip &amp; Exit
              </Button>
              <Button type="submit" isLoading={payBusy}>
                Submit Feedback
              </Button>
            </div>
          </form>
        ) : (
          <div className="text-center">
            {ratingSubmitted && (
              <p className="mb-3 text-sm font-medium text-emerald-700">
                Thanks for your feedback!
              </p>
            )}
            <Button onClick={onSessionClosed}>Done / Start Fresh</Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Badge
              variant={
                data.status === TableSessionStatus.OPEN
                  ? 'success'
                  : data.status === TableSessionStatus.PENDING_OPEN
                    ? 'warning'
                    : 'info'
              }
            >
              {data.status === TableSessionStatus.PENDING_OPEN
                ? 'Waiting Staff Confirmation'
                : data.status === TableSessionStatus.OPEN
                  ? 'Open Table Tab'
                  : data.status}
            </Badge>
            <h1 className="mt-2 text-xl font-bold text-slate-900">
              {tableLabel} — {data.session_label}
            </h1>
            <p className="text-xs text-slate-500">{data.restaurant.name}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={fetchHub}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </div>

        {data.join_code_plain && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200 bg-brand-soft px-4 py-3">
            <div className="flex items-center gap-2 text-sm text-slate-800">
              <Users className="h-4 w-4 text-brand" />
              <span>Friends at your table? Share Join Code:</span>
            </div>
            <span className="rounded-lg bg-white px-3 py-1 font-mono text-lg font-bold tracking-widest text-brand shadow-sm">
              {data.join_code_plain}
            </span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div>
            <p className="text-xs text-slate-500">Remaining Bill Balance</p>
            <p className="text-xl font-bold text-slate-900">
              {formatMoney(data.remaining_balance_minor, currency)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.status === TableSessionStatus.OPEN && (
              <Button variant="outline" onClick={onOrderMore}>
                <Plus className="h-4 w-4" />
                Order More
              </Button>
            )}
            {data.remaining_balance_minor > 0 && (
              <Button onClick={() => setPayModalOpen(true)}>
                <CreditCard className="h-4 w-4" />
                View &amp; Pay Bill
              </Button>
            )}
          </div>
        </div>

        {(data.status === TableSessionStatus.OPEN ||
          data.status === TableSessionStatus.PAYMENT_IN_PROGRESS) && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Quick Table Service
              </span>
              {serviceCooldownUntil > nowMs && (
                <span className="text-xs font-medium text-amber-700">
                  Wait {Math.ceil((serviceCooldownUntil - nowMs) / 1000)}s
                </span>
              )}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={serviceBusy || serviceCooldownUntil > nowMs}
                onClick={() =>
                  handleServiceRequest(ServiceRequestType.CALL_WAITER)
                }
              >
                <Bell className="h-3.5 w-3.5" />
                Waiter
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={serviceBusy || serviceCooldownUntil > nowMs}
                onClick={() =>
                  handleServiceRequest(ServiceRequestType.WATER_CUTLERY)
                }
              >
                <Droplets className="h-3.5 w-3.5" />
                Water
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={serviceBusy || serviceCooldownUntil > nowMs}
                onClick={() =>
                  handleServiceRequest(ServiceRequestType.BRING_BILL)
                }
              >
                <Receipt className="h-3.5 w-3.5" />
                Bring Bill
              </Button>
            </div>
            {serviceNotice && (
              <p className="mt-2 text-xs font-medium text-emerald-700">
                {serviceNotice}
              </p>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="space-y-3">
        {data.orders.map((order) => {
          const meta = ORDER_STATUS_META[order.status] ?? {
            label: order.status,
            variant: 'neutral' as const,
          };
          const undoSecs = computeUndoSecondsLeft(order.undo_deadline_at, nowMs);
          const canSelfCancel =
            order.status === OrderStatus.WAITING_CONFIRMATION ||
            (undoSecs > 0 && order.status === OrderStatus.SENT_TO_KITCHEN);
          const canRequestCancel =
            !canSelfCancel &&
            (order.status === OrderStatus.SENT_TO_KITCHEN ||
              order.status === OrderStatus.COOKING) &&
            order.cancel_request_status !== 'PENDING';

          return (
            <div
              key={order.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    Round {order.round_number ?? 1} ({order.order_number})
                  </span>
                  <Badge variant={meta.variant}>{meta.label}</Badge>
                </div>
                <span className="text-sm font-semibold text-slate-900">
                  {formatMoney(order.grand_total_minor, currency)}
                </span>
              </div>

              <ul className="mt-3 space-y-2 text-sm">
                {order.items.map((item) => (
                  <li
                    key={item.id}
                    className={[
                      'flex items-start justify-between gap-2',
                      item.kitchen_status === 'VOIDED'
                        ? 'text-slate-400 line-through'
                        : '',
                    ].join(' ')}
                  >
                    <div>
                      <span className="font-medium text-slate-800">
                        {item.quantity}x {item.item_name_snapshot}
                      </span>
                      {item.modifiers.length > 0 && (
                        <p className="text-xs text-slate-500">
                          {item.modifiers
                            .map((m) => m.option_name_snapshot)
                            .join(', ')}
                        </p>
                      )}
                      {item.cooking_note && (
                        <p className="text-xs italic text-amber-700">
                          Note: {item.cooking_note}
                        </p>
                      )}
                    </div>
                    <Badge
                      variant={
                        item.kitchen_status === 'READY' ||
                        item.kitchen_status === 'SERVED'
                          ? 'success'
                          : item.kitchen_status === 'VOIDED'
                            ? 'danger'
                            : 'neutral'
                      }
                    >
                      {item.kitchen_status}
                    </Badge>
                  </li>
                ))}
              </ul>

              {(canSelfCancel || canRequestCancel || order.cancel_request_status === 'PENDING') && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  {canSelfCancel && (
                    <Button
                      variant="outline"
                      size="sm"
                      isLoading={cancellingId === order.id}
                      onClick={() => handleCancelOrder(order)}
                    >
                      <XCircle className="h-3.5 w-3.5 text-rose-600" />
                      {undoSecs > 0
                        ? `Undo / Cancel (${undoSecs}s)`
                        : 'Cancel Order'}
                    </Button>
                  )}

                  {canRequestCancel && (
                    <Button
                      variant="outline"
                      size="sm"
                      isLoading={cancellingId === order.id}
                      onClick={() => handleCancelOrder(order)}
                    >
                      <Clock className="h-3.5 w-3.5 text-amber-600" />
                      Request Cancellation
                    </Button>
                  )}

                  {order.cancel_request_status === 'PENDING' && (
                    <Badge variant="warning">
                      Cancellation requested — checking with kitchen
                    </Badge>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* View & Pay Bill Modal */}
      <Modal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title={`Bill Summary — ${tableLabel}`}
        subtitle="Review your rounds, split with friends, or notify staff to settle at the table."
      >
        <div className="space-y-4">
          <div className="space-y-1.5 rounded-xl bg-slate-50 p-4 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatMoney(data.subtotal_minor, currency)}</span>
            </div>
            {data.discount_minor > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span>-{formatMoney(data.discount_minor, currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Taxes</span>
              <span>{formatMoney(data.tax_total_minor, currency)}</span>
            </div>
            {data.paid_total_minor > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Already Paid</span>
                <span>-{formatMoney(data.paid_total_minor, currency)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
              <span>Balance Due</span>
              <span>{formatMoney(data.remaining_balance_minor, currency)}</span>
            </div>
          </div>

          {/* Equal-Split Calculator */}
          <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm">
            <div className="flex items-center gap-2">
              <span className="text-slate-700">Split equally by</span>
              <select
                value={splitPeople}
                onChange={(e) => setSplitPeople(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
              >
                {[2, 3, 4, 5, 6, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} people
                  </option>
                ))}
              </select>
            </div>
            <span className="font-bold text-brand">
              {formatMoney(
                Math.ceil(data.remaining_balance_minor / splitPeople),
                currency
              )}{' '}
              / person
            </span>
          </div>

          {data.status === TableSessionStatus.PAYMENT_IN_PROGRESS && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="font-semibold">
                Payment in progress — new orders are paused so the bill stays
                accurate.
              </p>
              {onlineTestOrderId && (
                <p className="mt-1 font-mono">
                  Test Gateway Order ID: {onlineTestOrderId} (awaiting webhook or
                  staff capture)
                </p>
              )}
              <Button
                variant="outline"
                size="sm"
                className="mt-2"
                isLoading={payBusy}
                onClick={handleCancelPaymentLock}
              >
                Unlock Table &amp; Keep Ordering
              </Button>
            </div>
          )}

          <div className="grid gap-2.5 sm:grid-cols-2">
            <Button
              variant="secondary"
              isLoading={payBusy}
              onClick={() => handleStartPayment('COUNTER')}
            >
              Pay Cash / Card at Table
            </Button>
            <Button
              isLoading={payBusy}
              onClick={() => handleStartPayment('ONLINE')}
            >
              Pay Online (Test Mode)
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function TakeawayTokenTracker({
  orderId,
  onOrderAnother,
}: {
  orderId: string;
  onOrderAnother: () => void;
}) {
  const [order, setOrder] = useState<
    (TrackedOrder & { restaurant: { name: string; currency_code: string } }) | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchOrder = useCallback(async () => {
    const deviceToken = getOrCreateGuestDeviceToken();
    try {
      const res = await apiRequest<{
        order: TrackedOrder & {
          restaurant: { name: string; currency_code: string };
        };
      }>(
        `/api/v1/public/takeaway/${orderId}?device_token=${encodeURIComponent(deviceToken)}`
      );
      setOrder(res.order);
      setError(null);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    fetchOrder();
    const deviceToken = getOrCreateGuestDeviceToken();
    const socket = createRealtimeSocket({
      takeaway_order_id: orderId,
      device_token: deviceToken,
    });
    socket.on('kds:item_updated', fetchOrder);
    const timer = setInterval(fetchOrder, 5000);
    return () => {
      socket.disconnect();
      clearInterval(timer);
    };
  }, [fetchOrder, orderId]);

  const handleCancel = async () => {
    if (!order) return;
    setCancelling(true);
    try {
      await apiRequest(`/api/v1/orders/${order.id}/cancel`, {
        method: 'POST',
        body: { device_token: getOrCreateGuestDeviceToken() },
      });
      await fetchOrder();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Cancel failed.');
    } finally {
      setCancelling(false);
    }
  };

  if (loading && !order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 text-center text-sm text-slate-500">
        Loading your takeaway token...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 text-center">
        <p className="text-sm text-rose-600">
          {error || 'Takeaway order not found.'}
        </p>
        <Button className="mt-4" onClick={onOrderAnother}>
          Back to Takeaway Menu
        </Button>
      </div>
    );
  }

  const meta = ORDER_STATUS_META[order.status] ?? {
    label: order.status,
    variant: 'neutral' as const,
  };
  const currency = order.restaurant.currency_code || 'INR';

  return (
    <div className="mx-auto max-w-xl space-y-5 px-4 py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <Badge variant={meta.variant}>{meta.label}</Badge>
        <p className="mt-4 text-xs uppercase tracking-wider text-slate-400">
          Your Pickup Token
        </p>
        <h1 className="mt-1 font-mono text-4xl font-extrabold text-slate-900">
          {order.pickup_token || order.order_number}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {order.status === OrderStatus.AWAITING_COUNTER_PAYMENT
            ? 'Please pay at the counter and show this token so the kitchen starts cooking.'
            : order.status === OrderStatus.READY
              ? 'Your order is packed and ready at the pickup counter!'
              : 'Track live status below.'}
        </p>

        {order.invoices?.[0] && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Paid · Invoice {order.invoices[0].invoice_number}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <span className="font-semibold text-slate-900">Order Summary</span>
          <span className="font-bold text-slate-900">
            {formatMoney(order.grand_total_minor, currency)}
          </span>
        </div>
        <ul className="mt-3 space-y-2 text-sm">
          {order.items.map((item) => (
            <li key={item.id} className="flex justify-between">
              <span>
                {item.quantity}x {item.item_name_snapshot}
              </span>
              <span className="text-slate-600">
                {formatMoney(item.line_total_minor, currency)}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4">
          {(order.status === OrderStatus.AWAITING_COUNTER_PAYMENT ||
            order.status === OrderStatus.AWAITING_PAYMENT) && (
            <Button
              variant="outline"
              size="sm"
              isLoading={cancelling}
              onClick={handleCancel}
            >
              <Timer className="h-3.5 w-3.5 text-rose-600" />
              Cancel Order
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={onOrderAnother}>
            New Takeaway Order
          </Button>
        </div>
      </div>
    </div>
  );
}
