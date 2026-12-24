import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { formatMoney, OrderType } from '@food-platform/shared';
import { SafeAreaView } from 'react-native-safe-area-context';
import type {
  ActiveTableSessionSummary,
  CartLineItem,
  PersistedGuestTableSession,
} from '../lib/types';
import { computeCartLineUnitMinor } from '../lib/storage';
import { ActionButton, COLORS, DietaryBadge } from './UiPrimitives';

interface CartCheckoutModalProps {
  visible: boolean;
  onClose: () => void;
  mode: typeof OrderType.DINE_IN | typeof OrderType.TAKEAWAY;
  currencyCode: string;
  taxInclusive: boolean;
  tableName: string | null;
  items: CartLineItem[];
  guestSession: PersistedGuestTableSession | null;
  activeTableSessions: ActiveTableSessionSummary[];
  outOfStockIds: string[];
  submitting: boolean;
  submitError: string | null;
  onUpdateQty: (lineKey: string, delta: number) => void;
  onRemoveLine: (lineKey: string) => void;
  onClearCart: () => void;
  onSubmitOrder: (payload: {
    guestName: string;
    customerPhone: string;
    paymentChoice: 'COUNTER' | 'ONLINE';
    joinCode: string;
    startSeparateBill: boolean;
    selectedSessionId: string | null;
  }) => void;
}

export function CartCheckoutModal({
  visible,
  onClose,
  mode,
  currencyCode,
  taxInclusive,
  tableName,
  items,
  guestSession,
  activeTableSessions,
  outOfStockIds,
  submitting,
  submitError,
  onUpdateQty,
  onRemoveLine,
  onClearCart,
  onSubmitOrder,
}: CartCheckoutModalProps) {
  const [guestName, setGuestName] = useState(guestSession?.guestName || '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentChoice, setPaymentChoice] = useState<'COUNTER' | 'ONLINE'>(
    'COUNTER'
  );
  const [joinOrSeparate, setJoinOrSeparate] = useState<'JOIN' | 'SEPARATE'>(
    'JOIN'
  );
  const [joinCode, setJoinCode] = useState('');

  const subtotalMinor = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + computeCartLineUnitMinor(item) * item.quantity,
        0
      ),
    [items]
  );

  const estimatedTaxMinor = useMemo(() => {
    if (taxInclusive) return 0;
    return items.reduce((sum, item) => {
      const lineTotal = computeCartLineUnitMinor(item) * item.quantity;
      return sum + Math.round((lineTotal * item.taxRateBps) / 10000);
    }, 0);
  }, [items, taxInclusive]);

  const estimatedGrandMinor = subtotalMinor + estimatedTaxMinor;
  const needsJoinOrSeparateDecision =
    mode === OrderType.DINE_IN &&
    !guestSession &&
    activeTableSessions.length > 0;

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
            <Text style={styles.headerTitle}>
              {mode === OrderType.DINE_IN
                ? `Table ${tableName || ''} Cart`
                : 'Takeaway Checkout'}
            </Text>
            <Text style={styles.headerSub}>
              {items.reduce((s, i) => s + i.quantity, 0)} item(s) ready to order
            </Text>
          </View>
          <View style={styles.headerActions}>
            {items.length > 0 ? (
              <Pressable onPress={onClearCart} style={styles.clearTouch}>
                <Text style={styles.clearText}>Clear</Text>
              </Pressable>
            ) : null}
            <ActionButton
              label="Close"
              variant="secondary"
              onPress={onClose}
              style={styles.closeBtn}
            />
          </View>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {items.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>Your cart is empty</Text>
              <Text style={styles.emptySub}>
                Add dishes from the menu to place an order.
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.card}>
                {items.map((item) => {
                  const isOos = outOfStockIds.includes(item.menuItemId);
                  const lineTotal =
                    computeCartLineUnitMinor(item) * item.quantity;
                  return (
                    <View
                      key={item.lineKey}
                      style={[styles.lineRow, isOos && styles.lineRowOos]}
                    >
                      <View style={styles.lineLeft}>
                        <View style={styles.lineTitleRow}>
                          <DietaryBadge dietaryType={item.dietaryType} />
                          <Text style={styles.lineName}>{item.name}</Text>
                        </View>
                        {item.modifiers.length > 0 ? (
                          <Text style={styles.lineMeta}>
                            {item.modifiers.map((m) => m.name).join(', ')}
                          </Text>
                        ) : null}
                        {item.cookingNote ? (
                          <Text style={styles.lineNote}>
                            Note: {item.cookingNote}
                          </Text>
                        ) : null}
                        {isOos ? (
                          <Text style={styles.oosTag}>
                            Out of stock — remove to continue
                          </Text>
                        ) : null}
                      </View>

                      <View style={styles.lineRight}>
                        <View style={styles.qtyRow}>
                          <Pressable
                            onPress={() => onUpdateQty(item.lineKey, -1)}
                            style={styles.qtyBtn}
                          >
                            <Text style={styles.qtyBtnText}>−</Text>
                          </Pressable>
                          <Text style={styles.qtyCount}>{item.quantity}</Text>
                          <Pressable
                            onPress={() => onUpdateQty(item.lineKey, 1)}
                            style={styles.qtyBtn}
                          >
                            <Text style={styles.qtyBtnText}>+</Text>
                          </Pressable>
                        </View>
                        <Text style={styles.linePrice}>
                          {formatMoney(lineTotal, currencyCode)}
                        </Text>
                        <Pressable onPress={() => onRemoveLine(item.lineKey)}>
                          <Text style={styles.removeText}>Remove</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Guest Details</Text>
                {mode === OrderType.DINE_IN ? (
                  <>
                    <Text style={styles.fieldLabel}>
                      Your First Name (optional)
                    </Text>
                    <TextInput
                      value={guestName}
                      onChangeText={setGuestName}
                      placeholder="e.g. Aarav"
                      placeholderTextColor={COLORS.inkSubtle}
                      style={styles.input}
                    />

                    {needsJoinOrSeparateDecision ? (
                      <View style={styles.joinBox}>
                        <Text style={styles.joinHeading}>
                          Table {tableName} already has an open bill (
                          {activeTableSessions[0].session_label})
                        </Text>
                        <View style={styles.toggleRow}>
                          <Pressable
                            onPress={() => setJoinOrSeparate('JOIN')}
                            style={[
                              styles.choicePill,
                              joinOrSeparate === 'JOIN' &&
                                styles.choicePillActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.choicePillText,
                                joinOrSeparate === 'JOIN' &&
                                  styles.choicePillTextActive,
                              ]}
                            >
                              Join Friend&apos;s Bill
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => setJoinOrSeparate('SEPARATE')}
                            style={[
                              styles.choicePill,
                              joinOrSeparate === 'SEPARATE' &&
                                styles.choicePillActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.choicePillText,
                                joinOrSeparate === 'SEPARATE' &&
                                  styles.choicePillTextActive,
                              ]}
                            >
                              Start Separate Bill
                            </Text>
                          </Pressable>
                        </View>
                        {joinOrSeparate === 'JOIN' ? (
                          <TextInput
                            value={joinCode}
                            onChangeText={setJoinCode}
                            keyboardType="number-pad"
                            maxLength={4}
                            placeholder="4-digit Join Code from friend"
                            placeholderTextColor={COLORS.inkSubtle}
                            style={styles.input}
                          />
                        ) : null}
                      </View>
                    ) : null}
                  </>
                ) : (
                  <>
                    <Text style={styles.fieldLabel}>Your Name *</Text>
                    <TextInput
                      value={guestName}
                      onChangeText={setGuestName}
                      placeholder="Full name for pickup token"
                      placeholderTextColor={COLORS.inkSubtle}
                      style={styles.input}
                    />
                    <Text style={styles.fieldLabel}>10-Digit Mobile Number *</Text>
                    <TextInput
                      value={customerPhone}
                      onChangeText={setCustomerPhone}
                      keyboardType="phone-pad"
                      maxLength={15}
                      placeholder="e.g. 9876543210"
                      placeholderTextColor={COLORS.inkSubtle}
                      style={styles.input}
                    />
                    <Text style={styles.fieldLabel}>Payment Method</Text>
                    <View style={styles.toggleRow}>
                      <Pressable
                        onPress={() => setPaymentChoice('COUNTER')}
                        style={[
                          styles.choicePill,
                          paymentChoice === 'COUNTER' && styles.choicePillActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.choicePillText,
                            paymentChoice === 'COUNTER' &&
                              styles.choicePillTextActive,
                          ]}
                        >
                          Pay at Counter
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setPaymentChoice('ONLINE')}
                        style={[
                          styles.choicePill,
                          paymentChoice === 'ONLINE' && styles.choicePillActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.choicePillText,
                            paymentChoice === 'ONLINE' &&
                              styles.choicePillTextActive,
                          ]}
                        >
                          Pay Online (Test)
                        </Text>
                      </Pressable>
                    </View>
                  </>
                )}
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Order Summary</Text>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Items Subtotal</Text>
                  <Text style={styles.summaryVal}>
                    {formatMoney(subtotalMinor, currencyCode)}
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>
                    {taxInclusive ? 'Taxes (Included)' : 'Estimated Taxes'}
                  </Text>
                  <Text style={styles.summaryVal}>
                    {taxInclusive
                      ? 'Included'
                      : formatMoney(estimatedTaxMinor, currencyCode)}
                  </Text>
                </View>
                <View style={[styles.summaryRow, styles.summaryTotalRow]}>
                  <Text style={styles.summaryTotalLabel}>Estimated Total</Text>
                  <Text style={styles.summaryTotalVal}>
                    {formatMoney(estimatedGrandMinor, currencyCode)}
                  </Text>
                </View>
              </View>

              {submitError ? (
                <View style={styles.errorCard}>
                  <Text style={styles.errorText}>{submitError}</Text>
                </View>
              ) : null}
            </>
          )}
        </ScrollView>

        {items.length > 0 ? (
          <View style={styles.footer}>
            <ActionButton
              label={
                mode === OrderType.DINE_IN
                  ? `Place Round Order · ${formatMoney(estimatedGrandMinor, currencyCode)}`
                  : `Place Takeaway Order · ${formatMoney(estimatedGrandMinor, currencyCode)}`
              }
              loading={submitting}
              onPress={() =>
                onSubmitOrder({
                  guestName,
                  customerPhone,
                  paymentChoice,
                  joinCode,
                  startSeparateBill:
                    needsJoinOrSeparateDecision &&
                    joinOrSeparate === 'SEPARATE',
                  selectedSessionId:
                    needsJoinOrSeparateDecision && joinOrSeparate === 'JOIN'
                      ? activeTableSessions[0].id
                      : null,
                })
              }
            />
          </View>
        ) : null}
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
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  headerSub: {
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  clearTouch: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  clearText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.roseText,
  },
  closeBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
  },
  emptyBox: {
    padding: 36,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.ink,
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  lineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceMuted,
  },
  lineRowOos: {
    backgroundColor: COLORS.roseBg,
    borderRadius: 10,
    paddingHorizontal: 8,
  },
  lineLeft: {
    flex: 1,
    gap: 3,
  },
  lineTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lineName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
    flexShrink: 1,
  },
  lineMeta: {
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  lineNote: {
    fontSize: 11,
    fontStyle: 'italic',
    color: COLORS.amberDark,
  },
  oosTag: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.roseText,
  },
  lineRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  qtyBtn: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
  },
  qtyCount: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  linePrice: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  removeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkSubtle,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkMuted,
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
  joinBox: {
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  joinHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.amberDark,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  choicePill: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  choicePillActive: {
    backgroundColor: COLORS.amberBg,
    borderColor: COLORS.amber,
  },
  choicePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  choicePillTextActive: {
    color: COLORS.amberDark,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryLabel: {
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  summaryVal: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
  },
  summaryTotalRow: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  summaryTotalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  summaryTotalVal: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.amberDark,
  },
  errorCard: {
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.roseText,
  },
  footer: {
    padding: 14,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
});
