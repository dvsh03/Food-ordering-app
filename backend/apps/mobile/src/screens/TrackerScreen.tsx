import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  formatMoney,
  OrderStatus,
  ServiceRequestType,
  TableSessionStatus,
} from '@food-platform/shared';
import { ApiClientError, apiRequest } from '../lib/api';
import { createRealtimeSocket } from '../lib/socket';
import { getOrCreateGuestDeviceToken } from '../lib/storage';
import type {
  PersistedGuestTableSession,
  PersistedTakeawayOrder,
  SessionHubPayload,
  TrackedOrder,
} from '../lib/types';
import { BillPaymentModal } from '../components/BillPaymentModal';
import {
  ActionButton,
  COLORS,
  StatusPill,
  type PillTone,
} from '../components/UiPrimitives';

const ORDER_STATUS_META: Record<string, { label: string; tone: PillTone }> = {
  [OrderStatus.AWAITING_PAYMENT]: {
    label: 'Awaiting Online Payment',
    tone: 'amber',
  },
  [OrderStatus.AWAITING_COUNTER_PAYMENT]: {
    label: 'Pay at Counter First',
    tone: 'amber',
  },
  [OrderStatus.WAITING_CONFIRMATION]: {
    label: 'Waiting Staff Confirmation',
    tone: 'amber',
  },
  [OrderStatus.SENT_TO_KITCHEN]: {
    label: 'Sent to Kitchen',
    tone: 'sky',
  },
  [OrderStatus.COOKING]: {
    label: 'Cooking Now',
    tone: 'amber',
  },
  [OrderStatus.READY]: {
    label: 'Ready!',
    tone: 'emerald',
  },
  [OrderStatus.SERVED_OR_PICKED_UP]: {
    label: 'Served / Completed',
    tone: 'emerald',
  },
  [OrderStatus.CANCELLED]: {
    label: 'Cancelled',
    tone: 'rose',
  },
  [OrderStatus.REJECTED]: {
    label: 'Rejected',
    tone: 'rose',
  },
};

function computeUndoSecondsLeft(
  deadlineIso: string | null,
  nowMs: number
): number {
  if (!deadlineIso) return 0;
  const diff = Math.ceil((new Date(deadlineIso).getTime() - nowMs) / 1000);
  return Math.max(0, diff);
}

interface TrackerScreenProps {
  dineInSession: PersistedGuestTableSession | null;
  takeawayOrder: PersistedTakeawayOrder | null;
  onOrderMoreDineIn: () => void;
  onOrderMoreTakeaway: () => void;
  onSessionClosed: () => void;
  onTakeawayDone: () => void;
}

export function TrackerScreen({
  dineInSession,
  takeawayOrder,
  onOrderMoreDineIn,
  onOrderMoreTakeaway,
  onSessionClosed,
  onTakeawayDone,
}: TrackerScreenProps) {
  if (dineInSession) {
    return (
      <DineInSessionView
        sessionInfo={dineInSession}
        onOrderMore={onOrderMoreDineIn}
        onSessionClosed={onSessionClosed}
      />
    );
  }
  if (takeawayOrder) {
    return (
      <TakeawayTrackerView
        orderInfo={takeawayOrder}
        onOrderMore={onOrderMoreTakeaway}
        onBackToEntry={onTakeawayDone}
      />
    );
  }
  return null;
}

function DineInSessionView({
  sessionInfo,
  onOrderMore,
  onSessionClosed,
}: {
  sessionInfo: PersistedGuestTableSession;
  onOrderMore: () => void;
  onSessionClosed: () => void;
}) {
  const [data, setData] = useState<SessionHubPayload['session'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelModalOrderId, setCancelModalOrderId] = useState<string | null>(
    null
  );
  const [cancelReason, setCancelReason] = useState('');

  const [serviceBusy, setServiceBusy] = useState(false);
  const [serviceCooldownUntil, setServiceCooldownUntil] = useState(0);
  const [serviceNotice, setServiceNotice] = useState<string | null>(null);

  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [onlineGatewayOrderId, setOnlineGatewayOrderId] = useState<
    string | null
  >(null);
  const [ratingSubmitted, setRatingSubmitted] = useState(false);

  const fetchHub = useCallback(async () => {
    try {
      const res = await apiRequest<SessionHubPayload>(
        `/api/v1/sessions/${sessionInfo.tableSessionId}`,
        { guestToken: sessionInfo.guestSessionToken }
      );
      setData(res.session);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to fetch table session.'
      );
    } finally {
      setLoading(false);
    }
  }, [sessionInfo.guestSessionToken, sessionInfo.tableSessionId]);

  useEffect(() => {
    void fetchHub();
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    const poll = setInterval(() => {
      void fetchHub();
    }, 5000);

    const socket = createRealtimeSocket({
      token: sessionInfo.guestSessionToken,
    });
    const refresh = () => {
      void fetchHub();
    };
    socket.on('session:updated', refresh);
    socket.on('session:closed', refresh);
    socket.on('kds:item_updated', refresh);

    return () => {
      clearInterval(timer);
      clearInterval(poll);
      socket.disconnect();
    };
  }, [fetchHub, sessionInfo.guestSessionToken]);

  const handleCancelOrder = async (orderId: string, reason?: string) => {
    setCancellingId(orderId);
    setError(null);
    try {
      const deviceToken = await getOrCreateGuestDeviceToken();
      await apiRequest(`/api/v1/orders/${orderId}/cancel`, {
        method: 'POST',
        body: {
          device_token: deviceToken,
          reason: reason?.trim() || undefined,
        },
      });
      setCancelModalOrderId(null);
      setCancelReason('');
      await fetchHub();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not cancel this order.'
      );
    } finally {
      setCancellingId(null);
    }
  };

  const handleServiceRequest = async (requestType: string) => {
    setServiceBusy(true);
    setServiceNotice(null);
    setError(null);
    try {
      await apiRequest(
        `/api/v1/sessions/${sessionInfo.tableSessionId}/service-request`,
        {
          method: 'POST',
          guestToken: sessionInfo.guestSessionToken,
          body: { request_type: requestType },
        }
      );
      setServiceCooldownUntil(Date.now() + 60_000);
      setServiceNotice('Request sent to your waiter!');
      await fetchHub();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not send service request (cooldown may apply).'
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
      }>(`/api/v1/billing/sessions/${sessionInfo.tableSessionId}/start-payment`, {
        method: 'POST',
        guestToken: sessionInfo.guestSessionToken,
        body: { payment_mode: paymentMode },
      });
      if (paymentMode === 'COUNTER') {
        try {
          await apiRequest(
            `/api/v1/sessions/${sessionInfo.tableSessionId}/service-request`,
            {
              method: 'POST',
              guestToken: sessionInfo.guestSessionToken,
              body: { request_type: ServiceRequestType.BRING_BILL },
            }
          );
        } catch {
          // Ignore 60s service cooldown error while bill lock succeeded
        }
        setServiceNotice('Bill locked! Waiter is coming to collect payment.');
      } else if (res.gateway_order?.gateway_order_id) {
        setOnlineGatewayOrderId(res.gateway_order.gateway_order_id);
      }
      await fetchHub();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not start settlement.'
      );
    } finally {
      setPayBusy(false);
    }
  };

  const handleCancelPaymentLock = async () => {
    setPayBusy(true);
    setError(null);
    try {
      await apiRequest(
        `/api/v1/billing/sessions/${sessionInfo.tableSessionId}/cancel-payment`,
        {
          method: 'POST',
          guestToken: sessionInfo.guestSessionToken,
        }
      );
      setOnlineGatewayOrderId(null);
      setPayModalOpen(false);
      await fetchHub();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not unlock table session.'
      );
    } finally {
      setPayBusy(false);
    }
  };

  const handleSubmitFeedback = async (payload: {
    stars: number;
    comment: string;
    contact: string;
  }) => {
    if (!data?.latest_invoice) return;
    setPayBusy(true);
    setError(null);
    try {
      await apiRequest(
        `/api/v1/public/invoices/${data.latest_invoice.id}/feedback`,
        {
          method: 'POST',
          body: {
            stars: payload.stars,
            comment: payload.comment.trim() || null,
            customer_contact_for_receipt: payload.contact.trim() || null,
          },
        }
      );
      setRatingSubmitted(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not submit feedback.'
      );
    } finally {
      setPayBusy(false);
    }
  };

  const cooldownSec = Math.max(
    0,
    Math.ceil((serviceCooldownUntil - nowMs) / 1000)
  );
  const currency = data?.restaurant.currency_code || 'INR';
  const isClosed =
    data?.status === TableSessionStatus.PAID_CLOSED ||
    data?.status === TableSessionStatus.REJECTED_CLOSED ||
    data?.status === TableSessionStatus.WRITE_OFF_CLOSED;

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.topTitle}>
            Table {sessionInfo.tableName} · {sessionInfo.floorName}
          </Text>
          <Text style={styles.topSub}>
            {data?.restaurant.name || 'Active Table Hub'}
          </Text>
        </View>
        <StatusPill
          label={isClosed ? 'Settled & Closed' : 'Live Table'}
          tone={isClosed ? 'emerald' : 'amber'}
        />
      </View>

      {loading && !data ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.amber} />
          <Text style={styles.muted}>Syncing table rounds...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
        >
          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {data?.join_code_plain && !isClosed ? (
            <View style={styles.joinCodeCard}>
              <View>
                <Text style={styles.joinLabel}>FRIEND JOIN CODE</Text>
                <Text style={styles.joinSub}>
                  Friends at this table enter this code to share this bill
                </Text>
              </View>
              <Text style={styles.joinCode}>{data.join_code_plain}</Text>
            </View>
          ) : null}

          {!isClosed ? (
            <View style={styles.serviceCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>Quick Table Service</Text>
                {cooldownSec > 0 ? (
                  <Text style={styles.cooldownText}>Wait {cooldownSec}s</Text>
                ) : null}
              </View>
              <View style={styles.serviceRow}>
                <ActionButton
                  label="Call Waiter"
                  variant="secondary"
                  disabled={serviceBusy || cooldownSec > 0}
                  onPress={() =>
                    handleServiceRequest(ServiceRequestType.CALL_WAITER)
                  }
                  style={styles.serviceBtn}
                />
                <ActionButton
                  label="Water / Cutlery"
                  variant="secondary"
                  disabled={serviceBusy || cooldownSec > 0}
                  onPress={() =>
                    handleServiceRequest(ServiceRequestType.WATER_CUTLERY)
                  }
                  style={styles.serviceBtn}
                />
                <ActionButton
                  label="Bring Bill"
                  variant="secondary"
                  disabled={serviceBusy || cooldownSec > 0}
                  onPress={() =>
                    handleServiceRequest(ServiceRequestType.BRING_BILL)
                  }
                  style={styles.serviceBtn}
                />
              </View>
              {serviceNotice ? (
                <Text style={styles.noticeText}>{serviceNotice}</Text>
              ) : null}
            </View>
          ) : null}

          {data?.orders.map((order) => {
            const meta = ORDER_STATUS_META[order.status] || {
              label: order.status,
              tone: 'neutral' as PillTone,
            };
            const undoLeft = computeUndoSecondsLeft(
              order.undo_deadline_at,
              nowMs
            );
            const canDirectUndo =
              order.status === OrderStatus.WAITING_CONFIRMATION ||
              order.status === OrderStatus.AWAITING_PAYMENT ||
              order.status === OrderStatus.AWAITING_COUNTER_PAYMENT ||
              (undoLeft > 0 && order.status === OrderStatus.SENT_TO_KITCHEN);
            const canRequestCancel =
              !canDirectUndo &&
              (order.status === OrderStatus.COOKING ||
                order.status === OrderStatus.SENT_TO_KITCHEN) &&
              order.cancel_request_status !== 'PENDING';

            return (
              <View key={order.id} style={styles.orderCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.orderHeading}>
                    Round {order.round_number || 1} · {order.order_number}
                  </Text>
                  <StatusPill label={meta.label} tone={meta.tone} />
                </View>

                {order.cancel_request_status === 'PENDING' ? (
                  <Text style={styles.cancelPending}>
                    Cancellation requested — awaiting manager approval
                  </Text>
                ) : null}

                {order.items.map((item) => (
                  <View key={item.id} style={styles.itemRow}>
                    <View style={styles.itemLeft}>
                      <Text style={styles.itemName}>
                        {item.quantity}x {item.item_name_snapshot}
                      </Text>
                      {item.modifiers.length > 0 ? (
                        <Text style={styles.itemMeta}>
                          {item.modifiers
                            .map((m) => m.option_name_snapshot)
                            .join(', ')}
                        </Text>
                      ) : null}
                      {item.cooking_note ? (
                        <Text style={styles.itemNote}>
                          Note: {item.cooking_note}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.itemRight}>
                      <Text style={styles.itemPrice}>
                        {formatMoney(item.line_total_minor, currency)}
                      </Text>
                      <Text style={styles.itemKitchen}>
                        {item.kitchen_status}
                      </Text>
                    </View>
                  </View>
                ))}

                <View style={styles.orderFooter}>
                  <Text style={styles.orderTotal}>
                    Round Total: {formatMoney(order.grand_total_minor, currency)}
                  </Text>
                  {canDirectUndo ? (
                    <ActionButton
                      label={
                        undoLeft > 0 && order.status === OrderStatus.SENT_TO_KITCHEN
                          ? `Undo (${undoLeft}s)`
                          : 'Cancel Order'
                      }
                      variant="danger"
                      loading={cancellingId === order.id}
                      onPress={() => handleCancelOrder(order.id)}
                      style={styles.smallBtn}
                    />
                  ) : canRequestCancel ? (
                    <ActionButton
                      label="Request Cancel"
                      variant="secondary"
                      onPress={() => setCancelModalOrderId(order.id)}
                      style={styles.smallBtn}
                    />
                  ) : null}
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}

      {data ? (
        <View style={styles.bottomBar}>
          <View style={styles.bottomTotals}>
            <Text style={styles.bottomLabel}>
              {isClosed ? 'Total Paid' : 'Balance Due'}
            </Text>
            <Text style={styles.bottomVal}>
              {formatMoney(
                isClosed ? data.final_total_minor : data.remaining_balance_minor,
                currency
              )}
            </Text>
          </View>
          <View style={styles.bottomActions}>
            {isClosed ? (
              <>
                <ActionButton
                  label="Rate & Receipt"
                  variant="secondary"
                  onPress={() => setPayModalOpen(true)}
                  style={styles.flexOne}
                />
                <ActionButton
                  label="New Table / Home"
                  onPress={onSessionClosed}
                  style={styles.flexOne}
                />
              </>
            ) : (
              <>
                <ActionButton
                  label="+ Add Items"
                  variant="secondary"
                  onPress={onOrderMore}
                  style={styles.flexOne}
                />
                <ActionButton
                  label="View & Pay Bill"
                  onPress={() => setPayModalOpen(true)}
                  style={styles.flexOne}
                />
              </>
            )}
          </View>
        </View>
      ) : null}

      <Modal
        visible={Boolean(cancelModalOrderId)}
        transparent
        animationType="fade"
        onRequestClose={() => setCancelModalOrderId(null)}
      >
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.sectionTitle}>Request Order Cancellation</Text>
            <Text style={styles.muted}>
              Kitchen preparation may have already started. Send a cancellation request to the floor manager?
            </Text>
            <TextInput
              value={cancelReason}
              onChangeText={setCancelReason}
              placeholder="Optional reason (e.g. ordered wrong spice)"
              placeholderTextColor={COLORS.inkSubtle}
              style={styles.input}
            />
            <View style={styles.serviceRow}>
              <ActionButton
                label="Keep Order"
                variant="secondary"
                onPress={() => setCancelModalOrderId(null)}
                style={styles.flexOne}
              />
              <ActionButton
                label="Send Request"
                variant="danger"
                loading={Boolean(cancellingId)}
                onPress={() => {
                  if (cancelModalOrderId) {
                    void handleCancelOrder(cancelModalOrderId, cancelReason);
                  }
                }}
                style={styles.flexOne}
              />
            </View>
          </View>
        </View>
      </Modal>

      {data ? (
        <BillPaymentModal
          visible={payModalOpen}
          onClose={() => setPayModalOpen(false)}
          session={data}
          busy={payBusy}
          onlineGatewayOrderId={onlineGatewayOrderId}
          ratingSubmitted={ratingSubmitted}
          onStartPayment={handleStartPayment}
          onCancelPaymentLock={handleCancelPaymentLock}
          onSubmitFeedback={handleSubmitFeedback}
        />
      ) : null}
    </View>
  );
}

function TakeawayTrackerView({
  orderInfo,
  onOrderMore,
  onBackToEntry,
}: {
  orderInfo: PersistedTakeawayOrder;
  onOrderMore: () => void;
  onBackToEntry: () => void;
}) {
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchOrder = useCallback(async () => {
    try {
      const deviceToken = await getOrCreateGuestDeviceToken();
      const res = await apiRequest<{ order: TrackedOrder }>(
        `/api/v1/public/takeaway/${orderInfo.orderId}?device_token=${encodeURIComponent(
          deviceToken
        )}`
      );
      setOrder(res.order);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to refresh takeaway status.'
      );
    } finally {
      setLoading(false);
    }
  }, [orderInfo.orderId]);

  useEffect(() => {
    let active = true;
    let socketCleanup: (() => void) | undefined;

    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    const poll = setInterval(() => void fetchOrder(), 5000);

    getOrCreateGuestDeviceToken().then((deviceToken) => {
      if (!active) return;
      const socket = createRealtimeSocket({
        takeaway_order_id: orderInfo.orderId,
        device_token: deviceToken,
      });
      socket.on('kds:item_updated', () => void fetchOrder());
      socket.on('session:updated', () => void fetchOrder());
      socketCleanup = () => socket.disconnect();
    });

    void fetchOrder();

    return () => {
      active = false;
      clearInterval(timer);
      clearInterval(poll);
      socketCleanup?.();
    };
  }, [fetchOrder, orderInfo.orderId]);

  const handleUndo = async () => {
    if (!order) return;
    setCancelling(true);
    try {
      const deviceToken = await getOrCreateGuestDeviceToken();
      await apiRequest(`/api/v1/orders/${order.id}/cancel`, {
        method: 'POST',
        body: { device_token: deviceToken },
      });
      await fetchOrder();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not cancel order.'
      );
    } finally {
      setCancelling(false);
    }
  };

  const meta =
    (order && ORDER_STATUS_META[order.status]) || {
      label: 'Syncing Status...',
      tone: 'amber' as PillTone,
    };
  const undoLeft = order
    ? computeUndoSecondsLeft(order.undo_deadline_at, nowMs)
    : 0;
  const canUndo =
    Boolean(order) &&
    (order?.status === OrderStatus.WAITING_CONFIRMATION ||
      order?.status === OrderStatus.AWAITING_PAYMENT ||
      order?.status === OrderStatus.AWAITING_COUNTER_PAYMENT ||
      (undoLeft > 0 && order?.status === OrderStatus.SENT_TO_KITCHEN));

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.topTitle}>Takeaway Pickup Tracker</Text>
          <Text style={styles.topSub}>Order {orderInfo.orderNumber}</Text>
        </View>
        <Pressable onPress={onBackToEntry}>
          <Text style={styles.backLink}>← Modes</Text>
        </Pressable>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.tokenHero}>
          <Text style={styles.tokenLabel}>YOUR PICKUP TOKEN</Text>
          <Text style={styles.tokenBig}>#{orderInfo.pickupToken}</Text>
          <StatusPill label={meta.label} tone={meta.tone} />
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {loading && !order ? (
          <ActivityIndicator size="large" color={COLORS.amber} />
        ) : order ? (
          <View style={styles.orderCard}>
            <Text style={styles.sectionTitle}>Items in Your Order</Text>
            {order.items.map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <View style={styles.itemLeft}>
                  <Text style={styles.itemName}>
                    {item.quantity}x {item.item_name_snapshot}
                  </Text>
                  {item.modifiers.length > 0 ? (
                    <Text style={styles.itemMeta}>
                      {item.modifiers
                        .map((m) => m.option_name_snapshot)
                        .join(', ')}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.itemRight}>
                  <Text style={styles.itemPrice}>
                    {formatMoney(item.line_total_minor, 'INR')}
                  </Text>
                  <Text style={styles.itemKitchen}>{item.kitchen_status}</Text>
                </View>
              </View>
            ))}
            <View style={styles.orderFooter}>
              <Text style={styles.orderTotal}>
                Grand Total: {formatMoney(order.grand_total_minor, 'INR')}
              </Text>
              {canUndo ? (
                <ActionButton
                  label={`Undo (${undoLeft}s)`}
                  variant="danger"
                  loading={cancelling}
                  onPress={handleUndo}
                  style={styles.smallBtn}
                />
              ) : null}
            </View>
          </View>
        ) : null}

        <ActionButton
          label="Refresh Status"
          variant="secondary"
          onPress={() => void fetchOrder()}
        />
        <ActionButton
          label="+ Start Another Takeaway Order"
          onPress={onOrderMore}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  topBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
  },
  topSub: {
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  backLink: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.amberDark,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  muted: {
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 14,
    gap: 12,
    paddingBottom: 24,
  },
  errorBox: {
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.roseText,
  },
  joinCodeCard: {
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  joinLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.amberDark,
  },
  joinSub: {
    fontSize: 11,
    color: COLORS.amberDark,
    maxWidth: 210,
    marginTop: 2,
  },
  joinCode: {
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 4,
    color: COLORS.ink,
  },
  serviceCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
  },
  cooldownText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.amberDark,
  },
  serviceRow: {
    flexDirection: 'row',
    gap: 8,
  },
  serviceBtn: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 8,
  },
  noticeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.emeraldText,
  },
  orderCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  orderHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
  },
  cancelPending: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.amberDark,
    backgroundColor: COLORS.amberBg,
    padding: 8,
    borderRadius: 8,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceMuted,
  },
  itemLeft: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  itemMeta: {
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  itemNote: {
    fontSize: 11,
    fontStyle: 'italic',
    color: COLORS.amberDark,
  },
  itemRight: {
    alignItems: 'flex-end',
  },
  itemPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  itemKitchen: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.inkSubtle,
  },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  orderTotal: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
  },
  smallBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
  },
  bottomBar: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  bottomTotals: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bottomLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  bottomVal: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.amberDark,
  },
  bottomActions: {
    flexDirection: 'row',
    gap: 10,
  },
  flexOne: {
    flex: 1,
  },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(12, 10, 9, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  dialogCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  input: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.ink,
  },
  tokenHero: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 22,
    alignItems: 'center',
    gap: 8,
  },
  tokenLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.inkSubtle,
    letterSpacing: 1,
  },
  tokenBig: {
    fontSize: 38,
    fontWeight: '900',
    color: COLORS.amberDark,
  },
});
