import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { formatMoney, TableSessionStatus } from '@food-platform/shared';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { SessionHubPayload } from '../lib/types';
import { ActionButton, COLORS, StatusPill } from './UiPrimitives';

interface BillPaymentModalProps {
  visible: boolean;
  onClose: () => void;
  session: SessionHubPayload['session'];
  busy: boolean;
  onlineGatewayOrderId: string | null;
  ratingSubmitted: boolean;
  onStartPayment: (mode: 'COUNTER' | 'ONLINE') => void;
  onCancelPaymentLock: () => void;
  onSubmitFeedback: (payload: {
    stars: number;
    comment: string;
    contact: string;
  }) => void;
}

export function BillPaymentModal({
  visible,
  onClose,
  session,
  busy,
  onlineGatewayOrderId,
  ratingSubmitted,
  onStartPayment,
  onCancelPaymentLock,
  onSubmitFeedback,
}: BillPaymentModalProps) {
  const [splitPeople, setSplitPeople] = useState(2);
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [contact, setContact] = useState('');

  const currency = session.restaurant.currency_code || 'INR';
  const remaining = Math.max(0, session.remaining_balance_minor);
  const perPersonMinor = Math.ceil(remaining / Math.max(1, splitPeople));
  const isClosed =
    session.status === TableSessionStatus.PAID_CLOSED ||
    session.status === TableSessionStatus.REJECTED_CLOSED ||
    session.status === TableSessionStatus.WRITE_OFF_CLOSED;
  const isPendingPayment =
    session.status === TableSessionStatus.PAYMENT_IN_PROGRESS;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>
              {isClosed ? 'Receipt & Feedback' : 'Table Bill & Payment'}
            </Text>
            <Text style={styles.subtitle}>{session.session_label}</Text>
          </View>
          <ActionButton
            label="Close"
            variant="secondary"
            onPress={onClose}
            style={styles.closeBtn}
          />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardHeading}>Bill Breakdown</Text>
              <StatusPill
                label={session.status.replace(/_/g, ' ')}
                tone={
                  isClosed
                    ? 'emerald'
                    : isPendingPayment
                      ? 'amber'
                      : 'sky'
                }
              />
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.label}>Subtotal</Text>
              <Text style={styles.val}>
                {formatMoney(session.subtotal_minor, currency)}
              </Text>
            </View>
            {session.discount_minor > 0 ? (
              <View style={styles.rowBetween}>
                <Text style={styles.label}>Discounts</Text>
                <Text style={[styles.val, { color: COLORS.emeraldText }]}>
                  -{formatMoney(session.discount_minor, currency)}
                </Text>
              </View>
            ) : null}
            <View style={styles.rowBetween}>
              <Text style={styles.label}>Taxes</Text>
              <Text style={styles.val}>
                {formatMoney(session.tax_total_minor, currency)}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.label}>Already Paid</Text>
              <Text style={styles.val}>
                {formatMoney(session.paid_total_minor, currency)}
              </Text>
            </View>
            <View style={[styles.rowBetween, styles.totalDivider]}>
              <Text style={styles.totalLabel}>Balance Due</Text>
              <Text style={styles.totalVal}>
                {formatMoney(remaining, currency)}
              </Text>
            </View>
          </View>

          {!isClosed ? (
            <>
              <View style={styles.card}>
                <Text style={styles.cardHeading}>Equal Split Estimator</Text>
                <View style={styles.splitRow}>
                  <Text style={styles.label}>Split equally among</Text>
                  <View style={styles.stepper}>
                    <Pressable
                      onPress={() => setSplitPeople((n) => Math.max(2, n - 1))}
                      style={styles.stepBtn}
                    >
                      <Text style={styles.stepBtnText}>−</Text>
                    </Pressable>
                    <Text style={styles.stepCount}>{splitPeople}</Text>
                    <Pressable
                      onPress={() => setSplitPeople((n) => Math.min(12, n + 1))}
                      style={styles.stepBtn}
                    >
                      <Text style={styles.stepBtnText}>+</Text>
                    </Pressable>
                  </View>
                </View>
                <Text style={styles.splitEstimate}>
                  Approx. {formatMoney(perPersonMinor, currency)} per person
                </Text>
              </View>

              {isPendingPayment ? (
                <View style={styles.lockedCard}>
                  <Text style={styles.lockedTitle}>
                    Table Bill Locked for Settlement
                  </Text>
                  <Text style={styles.lockedBody}>
                    {onlineGatewayOrderId
                      ? `Online gateway reference: ${onlineGatewayOrderId}. Complete payment with staff or unlock below if you want to order more items.`
                      : 'A waiter has been notified to settle your bill at the table.'}
                  </Text>
                  <ActionButton
                    label="Cancel Payment Selection & Unlock Bill"
                    variant="secondary"
                    loading={busy}
                    onPress={onCancelPaymentLock}
                  />
                </View>
              ) : (
                <View style={styles.actionsCard}>
                  <ActionButton
                    label={`Pay at Table (Cash / Card / UPI) · ${formatMoney(remaining, currency)}`}
                    loading={busy}
                    onPress={() => onStartPayment('COUNTER')}
                  />
                  <ActionButton
                    label="Start Online Payment (Test Gateway)"
                    variant="secondary"
                    loading={busy}
                    onPress={() => onStartPayment('ONLINE')}
                  />
                </View>
              )}
            </>
          ) : session.latest_invoice ? (
            <View style={styles.card}>
              <Text style={styles.cardHeading}>
                Thank You! Invoice #{session.latest_invoice.invoice_number}
              </Text>
              {ratingSubmitted ? (
                <Text style={styles.thanksMsg}>
                  Feedback submitted! Thank you for dining at{' '}
                  {session.restaurant.name}.
                </Text>
              ) : (
                <>
                  <Text style={styles.label}>Rate your experience (1–5)</Text>
                  <View style={styles.starRow}>
                    {[1, 2, 3, 4, 5].map((value) => (
                      <Pressable
                        key={value}
                        onPress={() => setStars(value)}
                        style={[
                          styles.starBtn,
                          stars >= value && styles.starBtnActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.starText,
                            stars >= value && styles.starTextActive,
                          ]}
                        >
                          ★ {value}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput
                    value={comment}
                    onChangeText={setComment}
                    placeholder="Optional comment about food or service"
                    placeholderTextColor={COLORS.inkSubtle}
                    style={styles.input}
                  />
                  <TextInput
                    value={contact}
                    onChangeText={setContact}
                    placeholder="Phone or email for digital receipt (optional)"
                    placeholderTextColor={COLORS.inkSubtle}
                    style={styles.input}
                  />
                  <ActionButton
                    label="Submit Feedback"
                    loading={busy}
                    onPress={() =>
                      onSubmitFeedback({ stars, comment, contact })
                    }
                  />
                </>
              )}
            </View>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  closeBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 14,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  label: {
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  val: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  totalDivider: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  totalVal: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.amberDark,
  },
  splitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
  },
  stepCount: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  splitEstimate: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.amberDark,
  },
  lockedCard: {
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  lockedTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.amberDark,
  },
  lockedBody: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.amberDark,
  },
  actionsCard: {
    gap: 10,
  },
  starRow: {
    flexDirection: 'row',
    gap: 6,
  },
  starBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starBtnActive: {
    backgroundColor: COLORS.amberBg,
    borderColor: COLORS.amber,
  },
  starText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  starTextActive: {
    color: COLORS.amberDark,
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
  thanksMsg: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.emeraldText,
  },
});
