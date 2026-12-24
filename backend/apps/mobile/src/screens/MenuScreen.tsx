import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  ApiErrorCode,
  DietaryType,
  formatMoney,
  OrderType,
  type PublicMenuItemDTO,
  type PublicMenuModifierGroupDTO,
} from '@food-platform/shared';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiClientError, apiRequest } from '../lib/api';
import { createRealtimeSocket } from '../lib/socket';
import {
  buildCartLineKey,
  clearCart,
  computeCartLineUnitMinor,
  createAttemptUuid,
  getOrCreateGuestDeviceToken,
  loadCart,
  saveCart,
  setGuestTableSession,
  setGuestTakeawayOrder,
} from '../lib/storage';
import type {
  ActiveTableSessionSummary,
  CartLineItem,
  CartModifierSnapshot,
  MenuCategoryBlock,
  MenuGroupBlock,
  PersistedGuestTableSession,
  PersistedTakeawayOrder,
  RestaurantHeader,
  StoredCart,
  TableInfoSummary,
} from '../lib/types';
import { CartCheckoutModal } from '../components/CartCheckoutModal';
import { ActionButton, COLORS, DietaryBadge, StatusPill } from '../components/UiPrimitives';

interface MenuScreenProps {
  mode: typeof OrderType.DINE_IN | typeof OrderType.TAKEAWAY;
  tableToken?: string;
  activeTableSession: PersistedGuestTableSession | null;
  activeTakeaway: PersistedTakeawayOrder | null;
  onBackToEntry: () => void;
  onTableSessionJoined: (session: PersistedGuestTableSession) => void;
  onOrderCreated: (result: {
    dineInSession?: PersistedGuestTableSession;
    takeawayOrder?: PersistedTakeawayOrder;
  }) => void;
  onOpenTracker: () => void;
}

export function MenuScreen({
  mode,
  tableToken,
  activeTableSession,
  activeTakeaway,
  onBackToEntry,
  onTableSessionJoined,
  onOrderCreated,
  onOpenTracker,
}: MenuScreenProps) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [restaurant, setRestaurant] = useState<RestaurantHeader | null>(null);
  const [tableInfo, setTableInfo] = useState<TableInfoSummary | null>(null);
  const [activeSessions, setActiveSessions] = useState<
    ActiveTableSessionSummary[]
  >([]);
  const [groups, setGroups] = useState<MenuGroupBlock[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [bestsellerOnly, setBestsellerOnly] = useState(false);
  const [hideSoldOut, setHideSoldOut] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');

  const [cart, setCart] = useState<StoredCart>({
    orderType: mode,
    tableToken: tableToken || null,
    tableName: null,
    items: [],
    updatedAt: new Date().toISOString(),
  });

  // Customization modal state
  const [customizingEntry, setCustomizingEntry] = useState<{
    item: PublicMenuItemDTO;
    category: MenuCategoryBlock;
  } | null>(null);
  const [selectedModifiers, setSelectedModifiers] = useState<
    Record<string, string[]>
  >({});
  const [cookingNote, setCookingNote] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [customError, setCustomError] = useState<string | null>(null);

  // Mode-Switch Guard
  const [pendingSwitchEntry, setPendingSwitchEntry] = useState<{
    item: PublicMenuItemDTO;
    category: MenuCategoryBlock;
    modifiers: CartModifierSnapshot[];
    note: string;
    qty: number;
  } | null>(null);

  // Join active table modal
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinNameInput, setJoinNameInput] = useState('');
  const [joinLoading, setJoinLoading] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Checkout state
  const [cartOpen, setCartOpen] = useState(false);
  const [attemptId, setAttemptId] = useState<string>(() => createAttemptUuid());
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [outOfStockIds, setOutOfStockIds] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      let tableRes: {
        restaurant: RestaurantHeader;
        table: TableInfoSummary;
        active_sessions: ActiveTableSessionSummary[];
      } | null = null;
      let resolvedSlug = '';

      if (mode === OrderType.DINE_IN && tableToken) {
        tableRes = await apiRequest<{
          restaurant: RestaurantHeader;
          table: TableInfoSummary;
          active_sessions: ActiveTableSessionSummary[];
        }>(`/api/v1/public/table/${encodeURIComponent(tableToken)}`);
        resolvedSlug = tableRes.restaurant.slug;
      } else {
        const bootRes = await apiRequest<{ restaurant: RestaurantHeader }>(
          '/api/v1/public/bootstrap'
        );
        resolvedSlug = bootRes.restaurant.slug;
      }

      const menuQuery = resolvedSlug
        ? `?restaurant_slug=${encodeURIComponent(resolvedSlug)}`
        : '';
      const menuRes = await apiRequest<{
        restaurant: RestaurantHeader;
        groups: MenuGroupBlock[];
      }>(`/api/v1/public/menu${menuQuery}`);

      setLoadError(null);
      setRestaurant(tableRes?.restaurant || menuRes.restaurant);
      if (tableRes) {
        setTableInfo(tableRes.table);
        setActiveSessions(tableRes.active_sessions || []);
      } else {
        setTableInfo(null);
        setActiveSessions([]);
      }
      setGroups(menuRes.groups || []);
    } catch (err) {
      setRestaurant(null);
      setTableInfo(null);
      setActiveSessions([]);
      setGroups([]);
      setLoadError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not load menu from backend API.'
      );
    } finally {
      setLoading(false);
    }
  }, [mode, tableToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    let active = true;
    loadCart().then((stored) => {
      if (!active || !stored) return;
      if (
        stored.orderType === mode &&
        (mode !== OrderType.DINE_IN || stored.tableToken === (tableToken || null))
      ) {
        setCart(stored);
      } else if (stored.items.length > 0) {
        setCart(stored);
      }
    });
    return () => {
      active = false;
    };
  }, [mode, tableToken]);

  // Real-time stock updates when API is online
  useEffect(() => {
    if (!restaurant?.id) {
      return;
    }
    const socket = createRealtimeSocket({ restaurant_id: restaurant.id });
    socket.on(
      'menu:stock_changed',
      (payload: { menu_item_id: string; is_in_stock: boolean }) => {
        setGroups((prev) =>
          prev.map((grp) => ({
            ...grp,
            categories: grp.categories.map((cat) => ({
              ...cat,
              items: cat.items.map((it) =>
                it.id === payload.menu_item_id
                  ? { ...it, is_in_stock: payload.is_in_stock }
                  : it
              ),
            })),
          }))
        );
      }
    );
    return () => {
      socket.disconnect();
    };
  }, [restaurant?.id]);

  const persistCart = (next: StoredCart) => {
    setCart(next);
    void saveCart(next);
  };

  const allCategories = useMemo(
    () =>
      groups
        .flatMap((g) => g.categories)
        .sort((a, b) => a.sort_order - b.sort_order),
    [groups]
  );

  const visibleCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCategories
      .filter(
        (cat) => selectedCategoryId === 'ALL' || cat.id === selectedCategoryId
      )
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((item) => {
          if (
            vegOnly &&
            item.dietary_type !== DietaryType.VEG &&
            item.dietary_type !== DietaryType.VEGAN
          ) {
            return false;
          }
          if (bestsellerOnly && !item.is_bestseller) return false;
          if (hideSoldOut && !item.is_in_stock) return false;
          if (q) {
            const haystack = `${item.name} ${item.description || ''}`.toLowerCase();
            if (!haystack.includes(q)) return false;
          }
          return true;
        }),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [
    allCategories,
    selectedCategoryId,
    vegOnly,
    bestsellerOnly,
    hideSoldOut,
    searchQuery,
  ]);

  const activeCartForMode =
    cart.orderType === mode &&
    (mode !== OrderType.DINE_IN || cart.tableToken === (tableToken || null))
      ? cart.items
      : [];

  const cartCount = useMemo(
    () => activeCartForMode.reduce((s, item) => s + item.quantity, 0),
    [activeCartForMode]
  );
  const cartTotalMinor = useMemo(
    () =>
      activeCartForMode.reduce(
        (s, item) => s + computeCartLineUnitMinor(item) * item.quantity,
        0
      ),
    [activeCartForMode]
  );

  const isViewOnly = !restaurant || !restaurant.is_open_now || restaurant.is_paused;

  const openCustomizeModal = (
    item: PublicMenuItemDTO,
    category: MenuCategoryBlock
  ) => {
    const defaults: Record<string, string[]> = {};
    for (const mg of item.modifier_groups) {
      const inStock = mg.options.filter((o) => o.is_in_stock);
      if (mg.min_select >= 1 && inStock.length > 0) {
        defaults[mg.id] = [inStock[0].id];
      } else {
        defaults[mg.id] = [];
      }
    }
    setSelectedModifiers(defaults);
    setCookingNote('');
    setItemQty(1);
    setCustomError(null);
    setCustomizingEntry({ item, category });
  };

  const toggleModifierOption = (
    group: PublicMenuModifierGroupDTO,
    optionId: string
  ) => {
    setSelectedModifiers((prev) => {
      const current = prev[group.id] || [];
      if (group.max_select === 1) {
        if (current.includes(optionId) && group.min_select === 0) {
          return { ...prev, [group.id]: [] };
        }
        return { ...prev, [group.id]: [optionId] };
      }
      if (current.includes(optionId)) {
        return {
          ...prev,
          [group.id]: current.filter((id) => id !== optionId),
        };
      }
      if (current.length >= group.max_select) {
        return prev;
      }
      return { ...prev, [group.id]: [...current, optionId] };
    });
  };

  const commitAddToCart = (payload: {
    item: PublicMenuItemDTO;
    category: MenuCategoryBlock;
    modifiers: CartModifierSnapshot[];
    note: string;
    qty: number;
    replaceExisting: boolean;
  }) => {
    const lineKey = buildCartLineKey(
      payload.item.id,
      payload.modifiers.map((m) => m.id),
      payload.note
    );

    const baseItems = payload.replaceExisting ? [] : [...cart.items];
    const existingIdx = baseItems.findIndex((i) => i.lineKey === lineKey);
    if (existingIdx >= 0) {
      baseItems[existingIdx] = {
        ...baseItems[existingIdx],
        quantity: baseItems[existingIdx].quantity + payload.qty,
      };
    } else {
      baseItems.push({
        lineKey,
        menuItemId: payload.item.id,
        name: payload.item.name,
        imageUrl: payload.item.image_url,
        dietaryType: payload.item.dietary_type,
        basePriceMinor: payload.item.base_price_minor,
        quantity: payload.qty,
        modifiers: payload.modifiers,
        cookingNote: payload.note.trim(),
        taxRateBps: payload.category.tax_slab?.total_rate_bps ?? 0,
        taxSlabName: payload.category.tax_slab?.name ?? 'Tax',
      });
    }

    persistCart({
      orderType: mode,
      tableToken: tableToken || null,
      tableName: tableInfo?.table_name || null,
      items: baseItems,
      updatedAt: new Date().toISOString(),
    });
    setAttemptId(createAttemptUuid());
    setOutOfStockIds([]);
  };

  const handleConfirmCustomize = () => {
    if (!customizingEntry) return;
    const { item, category } = customizingEntry;

    const chosenSnapshots: CartModifierSnapshot[] = [];
    for (const mg of item.modifier_groups) {
      const pickedIds = selectedModifiers[mg.id] || [];
      if (pickedIds.length < mg.min_select) {
        setCustomError(
          `Please choose at least ${mg.min_select} option(s) for ${mg.name}.`
        );
        return;
      }
      for (const optId of pickedIds) {
        const opt = mg.options.find((o) => o.id === optId);
        if (opt) {
          chosenSnapshots.push({
            id: opt.id,
            groupName: mg.name,
            name: opt.name,
            priceDeltaMinor: opt.price_delta_minor,
          });
        }
      }
    }

    const conflict =
      cart.items.length > 0 &&
      (cart.orderType !== mode ||
        (mode === OrderType.DINE_IN &&
          cart.tableToken !== (tableToken || null)));

    if (conflict) {
      setPendingSwitchEntry({
        item,
        category,
        modifiers: chosenSnapshots,
        note: cookingNote.trim(),
        qty: itemQty,
      });
      setCustomizingEntry(null);
      return;
    }

    commitAddToCart({
      item,
      category,
      modifiers: chosenSnapshots,
      note: cookingNote.trim(),
      qty: itemQty,
      replaceExisting: false,
    });
    setCustomizingEntry(null);
  };

  const handleUpdateQty = (lineKey: string, delta: number) => {
    const nextItems = cart.items
      .map((it) =>
        it.lineKey === lineKey ? { ...it, quantity: it.quantity + delta } : it
      )
      .filter((it) => it.quantity > 0);
    persistCart({
      ...cart,
      items: nextItems,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleJoinTable = async () => {
    if (!tableToken || !joinCodeInput.trim()) {
      setJoinError('Enter the 4-digit Join Code shown on your friend’s screen.');
      return;
    }
    setJoinLoading(true);
    setJoinError(null);
    try {
      const deviceToken = await getOrCreateGuestDeviceToken();
      const res = await apiRequest<{
        guest_session_token: string;
        table_session_id: string;
        table_name: string;
        floor_name: string;
      }>('/api/v1/public/sessions/join', {
        method: 'POST',
        body: {
          table_token: tableToken,
          join_code: joinCodeInput.trim(),
          device_token: deviceToken,
          guest_name: joinNameInput.trim() || undefined,
          table_session_id: activeSessions[0]?.id,
        },
      });
      const persisted: PersistedGuestTableSession = {
        tableToken,
        tableSessionId: res.table_session_id,
        guestSessionToken: res.guest_session_token,
        tableName: res.table_name,
        floorName: res.floor_name,
        guestName: joinNameInput.trim() || undefined,
      };
      await setGuestTableSession(persisted);
      onTableSessionJoined(persisted);
      setJoinModalOpen(false);
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : 'Invalid Join Code for this table.'
      );
    } finally {
      setJoinLoading(false);
    }
  };

  const handleSubmitOrder = async (checkout: {
    guestName: string;
    customerPhone: string;
    paymentChoice: 'COUNTER' | 'ONLINE';
    joinCode: string;
    startSeparateBill: boolean;
    selectedSessionId: string | null;
  }) => {
    if (isViewOnly || !restaurant) {
      setSubmitError(
        restaurant?.pause_message ||
          'Ordering is currently paused or outside store hours.'
      );
      return;
    }
    if (mode === OrderType.TAKEAWAY) {
      if (!checkout.guestName.trim()) {
        setSubmitError('Please enter your name for your pickup token.');
        return;
      }
      if (checkout.customerPhone.replace(/\D/g, '').length < 10) {
        setSubmitError('Please enter a valid 10-digit mobile number.');
        return;
      }
    }

    setSubmitting(true);
    setSubmitError(null);
    setOutOfStockIds([]);
    try {
      const deviceToken = await getOrCreateGuestDeviceToken();
      const bodyPayload = {
        order_type: mode,
        table_token: mode === OrderType.DINE_IN ? tableToken : undefined,
        table_session_id:
          mode === OrderType.DINE_IN
            ? activeTableSession?.tableSessionId ||
              checkout.selectedSessionId ||
              undefined
            : undefined,
        join_code:
          checkout.joinCode.trim() && !checkout.startSeparateBill
            ? checkout.joinCode.trim()
            : undefined,
        start_separate_bill: checkout.startSeparateBill || undefined,
        device_token: deviceToken,
        attempt_id: attemptId,
        guest_name:
          mode === OrderType.DINE_IN
            ? checkout.guestName.trim() || undefined
            : undefined,
        customer_name:
          mode === OrderType.TAKEAWAY ? checkout.guestName.trim() : undefined,
        customer_phone:
          mode === OrderType.TAKEAWAY
            ? checkout.customerPhone.trim()
            : undefined,
        payment_choice:
          mode === OrderType.TAKEAWAY ? checkout.paymentChoice : undefined,
        items: activeCartForMode.map((it) => ({
          menu_item_id: it.menuItemId,
          quantity: it.quantity,
          modifier_option_ids: it.modifiers.map((m) => m.id),
          cooking_note: it.cookingNote || undefined,
        })),
      };

      const res = await apiRequest<{
        order: {
          id: string;
          order_number: string;
          table_session_id: string | null;
          pickup_token: string | null;
        };
        guest_session_token?: string;
      }>('/api/v1/orders', {
        method: 'POST',
        body: bodyPayload,
        guestToken: activeTableSession?.guestSessionToken,
      });

      await clearCart();
      setCart({
        orderType: mode,
        tableToken: tableToken || null,
        tableName: tableInfo?.table_name || null,
        items: [],
        updatedAt: new Date().toISOString(),
      });
      setAttemptId(createAttemptUuid());
      setCartOpen(false);

      if (mode === OrderType.DINE_IN && tableToken && res.order.table_session_id) {
        const nextSession: PersistedGuestTableSession = {
          tableToken,
          tableSessionId: res.order.table_session_id,
          guestSessionToken:
            res.guest_session_token ||
            activeTableSession?.guestSessionToken ||
            '',
          tableName: tableInfo?.table_name || activeTableSession?.tableName || 'Table',
          floorName: tableInfo?.floor_name || activeTableSession?.floorName || 'Main',
          guestName: checkout.guestName.trim() || activeTableSession?.guestName,
        };
        await setGuestTableSession(nextSession);
        onOrderCreated({ dineInSession: nextSession });
      } else if (mode === OrderType.TAKEAWAY) {
        const takeaway: PersistedTakeawayOrder = {
          orderId: res.order.id,
          pickupToken: res.order.pickup_token || res.order.order_number,
          orderNumber: res.order.order_number,
        };
        await setGuestTakeawayOrder(takeaway);
        onOrderCreated({ takeawayOrder: takeaway });
      }
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        err.code === ApiErrorCode.ITEM_OUT_OF_STOCK &&
        Array.isArray(err.details)
      ) {
        const ids = (err.details as Array<{ menu_item_id: string }>).map(
          (d) => d.menu_item_id
        );
        setOutOfStockIds(ids);
        setSubmitError(
          'One or more items just ran out of stock. Remove highlighted items to continue.'
        );
      } else {
        setSubmitError(
          err instanceof Error
            ? err.message
            : 'Could not place order. Please try again.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const currency = restaurant?.currency_code || 'INR';

  const customLiveUnitMinor = useMemo(() => {
    if (!customizingEntry) return 0;
    let delta = 0;
    for (const mg of customizingEntry.item.modifier_groups) {
      const ids = selectedModifiers[mg.id] || [];
      for (const id of ids) {
        const opt = mg.options.find((o) => o.id === id);
        if (opt) delta += opt.price_delta_minor;
      }
    }
    return customizingEntry.item.base_price_minor + delta;
  }, [customizingEntry, selectedModifiers]);

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Pressable onPress={onBackToEntry} style={styles.backTouch}>
          <Text style={styles.backText}>← Modes</Text>
        </Pressable>
        <View style={styles.topCenter}>
          <Text style={styles.topTitle} numberOfLines={1}>
            {restaurant?.name || 'DineFlow Menu'}
          </Text>
          <Text style={styles.topSub}>
            {mode === OrderType.DINE_IN
              ? `Dine-In · ${tableInfo?.table_name || tableToken || 'Table'}`
              : 'Takeaway / Self-Pickup'}
          </Text>
        </View>
        {(mode === OrderType.DINE_IN && activeTableSession) ||
        (mode === OrderType.TAKEAWAY && activeTakeaway) ? (
          <Pressable onPress={onOpenTracker} style={styles.trackerPill}>
            <Text style={styles.trackerPillText}>
              {mode === OrderType.DINE_IN ? 'Table Bill' : 'Track'}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.topSpacer} />
        )}
      </View>

      {loading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={COLORS.amber} />
          <Text style={styles.loadingText}>Loading live menu...</Text>
        </View>
      ) : loadError || !restaurant ? (
        <View style={styles.centerState}>
          <Text style={styles.closedTitle}>Menu Unavailable</Text>
          <Text style={[styles.loadingText, { textAlign: 'center', paddingHorizontal: 24 }]}>
            {loadError || 'Restaurant menu not configured yet.'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            <ActionButton
              label="← Back to Modes"
              variant="secondary"
              onPress={onBackToEntry}
            />
            <ActionButton label="Retry" onPress={() => void loadData()} />
          </View>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            cartCount > 0 && styles.scrollWithCartPad,
          ]}
        >
          {isViewOnly ? (
            <View style={styles.closedBanner}>
              <Text style={styles.closedTitle}>View-Only Mode</Text>
              <Text style={styles.closedText}>
                {restaurant.pause_message ||
                  'Restaurant is currently closed or paused for new online orders.'}
              </Text>
            </View>
          ) : null}

          {mode === OrderType.DINE_IN &&
          activeSessions.length > 0 &&
          !activeTableSession ? (
            <View style={styles.joinBanner}>
              <View style={styles.joinBannerCopy}>
                <Text style={styles.joinBannerTitle}>
                  Friends already started {activeSessions[0].session_label}
                </Text>
                <Text style={styles.joinBannerSub}>
                  Enter their 4-digit Join Code to order onto the same table bill.
                </Text>
              </View>
              <ActionButton
                label="Join Bill"
                onPress={() => setJoinModalOpen(true)}
                style={styles.joinBtn}
              />
            </View>
          ) : null}

          <View style={styles.searchWrap}>
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search dishes..."
              placeholderTextColor={COLORS.inkSubtle}
              style={styles.searchInput}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              <Pressable
                onPress={() => setVegOnly((v) => !v)}
                style={[styles.filterChip, vegOnly && styles.filterChipActive]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    vegOnly && styles.filterChipTextActive,
                  ]}
                >
                  Veg Only
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setBestsellerOnly((v) => !v)}
                style={[
                  styles.filterChip,
                  bestsellerOnly && styles.filterChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    bestsellerOnly && styles.filterChipTextActive,
                  ]}
                >
                  Bestsellers
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setHideSoldOut((v) => !v)}
                style={[
                  styles.filterChip,
                  hideSoldOut && styles.filterChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    hideSoldOut && styles.filterChipTextActive,
                  ]}
                >
                  Hide Sold Out
                </Text>
              </Pressable>
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              <Pressable
                onPress={() => setSelectedCategoryId('ALL')}
                style={[
                  styles.catChip,
                  selectedCategoryId === 'ALL' && styles.catChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.catChipText,
                    selectedCategoryId === 'ALL' && styles.catChipTextActive,
                  ]}
                >
                  All Categories
                </Text>
              </Pressable>
              {allCategories.map((cat) => (
                <Pressable
                  key={cat.id}
                  onPress={() => setSelectedCategoryId(cat.id)}
                  style={[
                    styles.catChip,
                    selectedCategoryId === cat.id && styles.catChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.catChipText,
                      selectedCategoryId === cat.id && styles.catChipTextActive,
                    ]}
                  >
                    {cat.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {visibleCategories.map((cat) => (
            <View key={cat.id} style={styles.catSection}>
              <Text style={styles.catHeading}>{cat.name}</Text>
              {cat.items.map((item) => (
                <View key={item.id} style={styles.dishCard}>
                  <View style={styles.dishMain}>
                    <View style={styles.dishTopRow}>
                      <DietaryBadge dietaryType={item.dietary_type} />
                      {item.is_bestseller ? (
                        <StatusPill label="Bestseller" tone="amber" />
                      ) : null}
                      {!item.is_in_stock ? (
                        <StatusPill label="Sold Out" tone="rose" />
                      ) : null}
                    </View>
                    <Text style={styles.dishName}>{item.name}</Text>
                    {item.description ? (
                      <Text style={styles.dishDesc}>{item.description}</Text>
                    ) : null}
                    <View style={styles.dishMetaRow}>
                      <Text style={styles.dishPrice}>
                        {formatMoney(item.base_price_minor, currency)}
                      </Text>
                      {item.prep_time_minutes ? (
                        <Text style={styles.dishMeta}>
                          · ~{item.prep_time_minutes} min
                        </Text>
                      ) : null}
                      {item.modifier_groups.length > 0 ? (
                        <Text style={styles.dishMeta}>· Customizable</Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.dishActionCol}>
                    <ActionButton
                      label={item.is_in_stock ? '+ Add' : 'Sold Out'}
                      disabled={!item.is_in_stock || isViewOnly}
                      variant={item.is_in_stock ? 'primary' : 'secondary'}
                      onPress={() => openCustomizeModal(item, cat)}
                      style={styles.addBtn}
                    />
                  </View>
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
      )}

      {cartCount > 0 ? (
        <View style={styles.stickyCartWrap}>
          <Pressable
            onPress={() => setCartOpen(true)}
            style={styles.stickyCartBar}
          >
            <View>
              <Text style={styles.stickyCartCount}>
                {cartCount} item{cartCount === 1 ? '' : 's'}
              </Text>
              <Text style={styles.stickyCartTotal}>
                {formatMoney(cartTotalMinor, currency)}
              </Text>
            </View>
            <Text style={styles.stickyCartCta}>View Cart & Order →</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Dish Customization Modal */}
      <Modal
        visible={Boolean(customizingEntry)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setCustomizingEntry(null)}
      >
        <SafeAreaView style={styles.modalSafe}>
          {customizingEntry ? (
            <>
              <View style={styles.modalHeader}>
                <View style={styles.modalTitleCol}>
                  <DietaryBadge
                    dietaryType={customizingEntry.item.dietary_type}
                    showLabel
                  />
                  <Text style={styles.modalTitle}>
                    {customizingEntry.item.name}
                  </Text>
                </View>
                <ActionButton
                  label="Close"
                  variant="secondary"
                  onPress={() => setCustomizingEntry(null)}
                  style={styles.smallClose}
                />
              </View>

              <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.modalBody}
              >
                {customizingEntry.item.description ? (
                  <Text style={styles.dishDesc}>
                    {customizingEntry.item.description}
                  </Text>
                ) : null}

                {customizingEntry.item.modifier_groups.map((mg) => {
                  const picked = selectedModifiers[mg.id] || [];
                  return (
                    <View key={mg.id} style={styles.modGroup}>
                      <View style={styles.modHeader}>
                        <Text style={styles.modTitle}>{mg.name}</Text>
                        <StatusPill
                          label={
                            mg.min_select >= 1
                              ? `Required (${mg.min_select})`
                              : `Optional (max ${mg.max_select})`
                          }
                          tone={mg.min_select >= 1 ? 'amber' : 'neutral'}
                        />
                      </View>
                      {mg.options.map((opt) => {
                        const isSelected = picked.includes(opt.id);
                        return (
                          <Pressable
                            key={opt.id}
                            disabled={!opt.is_in_stock}
                            onPress={() => toggleModifierOption(mg, opt.id)}
                            style={[
                              styles.modOption,
                              isSelected && styles.modOptionSelected,
                              !opt.is_in_stock && styles.modOptionDisabled,
                            ]}
                          >
                            <Text style={styles.modOptionName}>
                              {opt.name}
                              {!opt.is_in_stock ? ' (Out of stock)' : ''}
                            </Text>
                            <Text style={styles.modOptionPrice}>
                              {opt.price_delta_minor > 0
                                ? `+${formatMoney(opt.price_delta_minor, currency)}`
                                : 'Included'}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  );
                })}

                <View style={styles.modGroup}>
                  <Text style={styles.modTitle}>Cooking Note (optional)</Text>
                  <TextInput
                    value={cookingNote}
                    onChangeText={setCookingNote}
                    maxLength={140}
                    placeholder="e.g. Less spicy, no coriander"
                    placeholderTextColor={COLORS.inkSubtle}
                    style={styles.searchInput}
                  />
                </View>

                <View style={styles.qtyControlRow}>
                  <Text style={styles.modTitle}>Quantity</Text>
                  <View style={styles.qtyStepper}>
                    <Pressable
                      onPress={() => setItemQty((q) => Math.max(1, q - 1))}
                      style={styles.qtyStepBtn}
                    >
                      <Text style={styles.qtyStepText}>−</Text>
                    </Pressable>
                    <Text style={styles.qtyStepVal}>{itemQty}</Text>
                    <Pressable
                      onPress={() => setItemQty((q) => Math.min(20, q + 1))}
                      style={styles.qtyStepBtn}
                    >
                      <Text style={styles.qtyStepText}>+</Text>
                    </Pressable>
                  </View>
                </View>

                {customError ? (
                  <Text style={styles.errorText}>{customError}</Text>
                ) : null}
              </ScrollView>

              <View style={styles.modalFooter}>
                <ActionButton
                  label={`Add to Cart · ${formatMoney(customLiveUnitMinor * itemQty, currency)}`}
                  onPress={handleConfirmCustomize}
                />
              </View>
            </>
          ) : null}
        </SafeAreaView>
      </Modal>

      {/* Mode-Switch Guard Modal */}
      <Modal
        visible={Boolean(pendingSwitchEntry)}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingSwitchEntry(null)}
      >
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>Switch Ordering Mode?</Text>
            <Text style={styles.dialogBody}>
              Your cart currently contains items from another table or order mode. Replace your cart to add this dish here?
            </Text>
            <View style={styles.dialogActions}>
              <ActionButton
                label="Keep Existing Cart"
                variant="secondary"
                onPress={() => setPendingSwitchEntry(null)}
                style={styles.flexBtn}
              />
              <ActionButton
                label="Replace Cart"
                variant="danger"
                onPress={() => {
                  if (!pendingSwitchEntry) return;
                  commitAddToCart({
                    ...pendingSwitchEntry,
                    replaceExisting: true,
                  });
                  setPendingSwitchEntry(null);
                }}
                style={styles.flexBtn}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Join Active Table Modal */}
      <Modal
        visible={joinModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setJoinModalOpen(false)}
      >
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>Join Open Table Bill</Text>
            <Text style={styles.dialogBody}>
              Ask a friend already at {tableInfo?.table_name} for their 4-digit Join Code.
            </Text>
            <TextInput
              value={joinCodeInput}
              onChangeText={setJoinCodeInput}
              keyboardType="number-pad"
              maxLength={4}
              placeholder="4-digit Join Code"
              placeholderTextColor={COLORS.inkSubtle}
              style={styles.searchInput}
            />
            <TextInput
              value={joinNameInput}
              onChangeText={setJoinNameInput}
              placeholder="Your first name (optional)"
              placeholderTextColor={COLORS.inkSubtle}
              style={styles.searchInput}
            />
            {joinError ? <Text style={styles.errorText}>{joinError}</Text> : null}
            <View style={styles.dialogActions}>
              <ActionButton
                label="Cancel"
                variant="secondary"
                onPress={() => setJoinModalOpen(false)}
                style={styles.flexBtn}
              />
              <ActionButton
                label="Join Table"
                loading={joinLoading}
                onPress={handleJoinTable}
                style={styles.flexBtn}
              />
            </View>
          </View>
        </View>
      </Modal>

      <CartCheckoutModal
        visible={cartOpen}
        onClose={() => setCartOpen(false)}
        mode={mode}
        currencyCode={currency}
        taxInclusive={restaurant?.tax_inclusive_pricing ?? false}
        tableName={tableInfo?.table_name || tableToken || null}
        items={activeCartForMode}
        guestSession={activeTableSession}
        activeTableSessions={activeSessions}
        outOfStockIds={outOfStockIds}
        submitting={submitting}
        submitError={submitError}
        onUpdateQty={handleUpdateQty}
        onRemoveLine={(lineKey) => handleUpdateQty(lineKey, -999)}
        onClearCart={() => {
          void clearCart();
          setCart({ ...cart, items: [] });
        }}
        onSubmitOrder={handleSubmitOrder}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backTouch: {
    paddingVertical: 6,
    paddingRight: 8,
  },
  backText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.amberDark,
  },
  topCenter: {
    flex: 1,
    alignItems: 'center',
  },
  topTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  topSub: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  trackerPill: {
    backgroundColor: COLORS.emeraldBg,
    borderWidth: 1,
    borderColor: COLORS.emeraldBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  trackerPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.emeraldText,
  },
  topSpacer: {
    width: 64,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    gap: 12,
    paddingBottom: 24,
  },
  scrollWithCartPad: {
    paddingBottom: 92,
  },
  previewBanner: {
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    borderRadius: 12,
    padding: 10,
  },
  previewText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.amberDark,
  },
  closedBanner: {
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
    borderRadius: 12,
    padding: 12,
    gap: 3,
  },
  closedTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.roseText,
  },
  closedText: {
    fontSize: 12,
    color: COLORS.roseText,
  },
  joinBanner: {
    backgroundColor: COLORS.skyBg,
    borderWidth: 1,
    borderColor: COLORS.skyBorder,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  joinBannerCopy: {
    flex: 1,
    gap: 2,
  },
  joinBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.skyText,
  },
  joinBannerSub: {
    fontSize: 11,
    color: COLORS.skyText,
  },
  joinBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
  },
  searchWrap: {
    gap: 8,
  },
  searchInput: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.ink,
  },
  filterRow: {
    gap: 8,
  },
  filterChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  filterChipActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  filterChipTextActive: {
    color: '#ffffff',
  },
  catChip: {
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  catChipActive: {
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amber,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  catChipTextActive: {
    color: COLORS.amberDark,
  },
  catSection: {
    gap: 10,
  },
  catHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
    marginTop: 4,
  },
  dishCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  dishMain: {
    flex: 1,
    gap: 4,
  },
  dishTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dishName: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  dishDesc: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.inkMuted,
  },
  dishMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  dishPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
  },
  dishMeta: {
    fontSize: 11,
    color: COLORS.inkSubtle,
  },
  dishActionCol: {
    alignItems: 'flex-end',
  },
  addBtn: {
    minHeight: 38,
    paddingHorizontal: 14,
  },
  stickyCartWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 14,
  },
  stickyCartBar: {
    backgroundColor: COLORS.ink,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  stickyCartCount: {
    color: '#d6d3d1',
    fontSize: 11,
    fontWeight: '600',
  },
  stickyCartTotal: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  stickyCartCta: {
    color: '#fbbf24',
    fontSize: 14,
    fontWeight: '800',
  },
  modalSafe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  modalHeader: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitleCol: {
    flex: 1,
    gap: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  smallClose: {
    minHeight: 36,
    paddingHorizontal: 12,
  },
  modalBody: {
    padding: 16,
    gap: 16,
  },
  modGroup: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    gap: 8,
  },
  modHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
  },
  modOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.bg,
  },
  modOptionSelected: {
    borderColor: COLORS.amber,
    backgroundColor: COLORS.amberBg,
  },
  modOptionDisabled: {
    opacity: 0.45,
  },
  modOptionName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  modOptionPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.amberDark,
  },
  qtyControlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  qtyStepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyStepText: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  qtyStepVal: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  modalFooter: {
    padding: 14,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.roseText,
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
  dialogTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink,
  },
  dialogBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.inkMuted,
  },
  dialogActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  flexBtn: {
    flex: 1,
  },
});
