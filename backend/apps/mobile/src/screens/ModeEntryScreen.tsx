import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { API_BASE_URL, ApiClientError, apiRequest, extractQrToken } from '../lib/api';
import type {
  PersistedGuestTableSession,
  PersistedTakeawayOrder,
  RestaurantHeader,
} from '../lib/types';
import { QrScannerModal } from '../components/QrScannerModal';
import { ActionButton, COLORS, StatusPill } from '../components/UiPrimitives';

interface ModeEntryScreenProps {
  activeTableSession: PersistedGuestTableSession | null;
  activeTakeaway: PersistedTakeawayOrder | null;
  onSelectDineIn: (tableToken: string) => void;
  onSelectTakeaway: () => void;
  onResumeTableSession: (session: PersistedGuestTableSession) => void;
  onResumeTakeaway: () => void;
}

export function ModeEntryScreen({
  activeTableSession,
  activeTakeaway,
  onSelectDineIn,
  onSelectTakeaway,
  onResumeTableSession,
  onResumeTakeaway,
}: ModeEntryScreenProps) {
  const [restaurant, setRestaurant] = useState<RestaurantHeader | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [tokenError, setTokenError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiRequest<{ restaurant: RestaurantHeader }>('/api/v1/public/bootstrap')
      .then((res) => {
        if (!cancelled && res.restaurant) {
          setRestaurant(res.restaurant);
          setLoadError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRestaurant(null);
          setLoadError(
            err instanceof ApiClientError && err.status === 404
              ? 'No restaurant configured yet. Register and set up your store on Owner Admin (/admin/register) first.'
              : `Could not reach ${API_BASE_URL}. Make sure apps/api is running (or set EXPO_PUBLIC_API_URL to your computer LAN IP).`
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleManualTableSubmit = () => {
    const parsed = extractQrToken(tokenInput);
    if (!parsed) {
      setTokenError(
        'Enter a valid table token or full /t/<token> QR URL.'
      );
      return;
    }
    setTokenError(null);
    onSelectDineIn(parsed);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <StatusPill label="Guest Mobile App" tone="amber" />
          <StatusPill
            label={
              !restaurant
                ? 'Not Configured'
                : restaurant.is_paused
                  ? 'Orders Paused'
                  : restaurant.is_open_now
                    ? 'Open Now'
                    : 'Closed (View Only)'
            }
            tone={
              !restaurant || restaurant.is_paused || !restaurant.is_open_now
                ? 'rose'
                : 'emerald'
            }
          />
        </View>
        <Text style={styles.brandName}>
          {restaurant?.name || 'DineFlow Guest App'}
        </Text>
        <Text style={styles.heroSub}>
          Order directly from your table QR or place a quick Takeaway pickup order.
        </Text>
      </View>

      {loadError ? (
        <View style={styles.previewNotice}>
          <Text style={styles.previewTitle}>Store Setup Required</Text>
          <Text style={styles.previewBody}>{loadError}</Text>
        </View>
      ) : null}

      {activeTableSession ? (
        <View style={styles.resumeCard}>
          <Text style={styles.resumeLabel}>Active Dine-In Session</Text>
          <Text style={styles.resumeTitle}>
            Table {activeTableSession.tableName} ({activeTableSession.floorName})
          </Text>
          <ActionButton
            label="Resume Live Table Hub"
            onPress={() => onResumeTableSession(activeTableSession)}
          />
        </View>
      ) : null}

      {activeTakeaway ? (
        <View style={styles.resumeCard}>
          <Text style={styles.resumeLabel}>Active Takeaway Pickup</Text>
          <Text style={styles.resumeTitle}>
            Token #{activeTakeaway.pickupToken} · Order {activeTakeaway.orderNumber}
          </Text>
          <ActionButton
            label="Track Takeaway Order"
            variant="secondary"
            onPress={onResumeTakeaway}
          />
        </View>
      ) : null}

      <View style={styles.modeCard}>
        <Text style={styles.modeBadge}>DINE-IN</Text>
        <Text style={styles.modeTitle}>At a Restaurant Table?</Text>
        <Text style={styles.modeBody}>
          Scan the QR standee on your table to load your open bill, add multiple rounds, and request waiter or bill service.
        </Text>

        <ActionButton
          label="Scan Table QR with Camera"
          onPress={() => setScannerOpen(true)}
        />

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or enter table token</Text>
          <View style={styles.dividerLine} />
        </View>

        <TextInput
          value={tokenInput}
          onChangeText={setTokenInput}
          placeholder="Paste QR URL or table token"
          placeholderTextColor={COLORS.inkSubtle}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
        />
        {tokenError ? <Text style={styles.errorText}>{tokenError}</Text> : null}

        <ActionButton
          label="Open Table Menu"
          variant="secondary"
          onPress={handleManualTableSubmit}
        />
      </View>

      <View style={styles.modeCard}>
        <Text style={[styles.modeBadge, { color: COLORS.emeraldText }]}>
          TAKEAWAY / SELF-PICKUP
        </Text>
        <Text style={styles.modeTitle}>Ordering for Pickup?</Text>
        <Text style={styles.modeBody}>
          No table needed. Enter your name and phone at checkout and get a live Pickup Token (#T-101) synced with the kitchen.
        </Text>
        <ActionButton
          label="Start Takeaway Order"
          variant="secondary"
          onPress={onSelectTakeaway}
        />
      </View>

      <QrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onTokenScanned={(token) => {
          setScannerOpen(false);
          setTokenInput(token);
          onSelectDineIn(token);
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
    gap: 8,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandName: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.ink,
    marginTop: 4,
  },
  heroSub: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.inkMuted,
  },
  previewNotice: {
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  previewTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.amberDark,
  },
  previewBody: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.amberDark,
  },
  resumeCard: {
    backgroundColor: COLORS.emeraldBg,
    borderWidth: 1,
    borderColor: COLORS.emeraldBorder,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  resumeLabel: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    color: COLORS.emeraldText,
  },
  resumeTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.ink,
  },
  modeCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
    gap: 10,
  },
  modeBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.amberDark,
    letterSpacing: 0.6,
  },
  modeTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  modeBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.inkMuted,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    fontSize: 11,
    color: COLORS.inkSubtle,
    fontWeight: '600',
  },
  input: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.ink,
  },
  errorText: {
    fontSize: 12,
    color: COLORS.roseText,
    fontWeight: '600',
  },
});
