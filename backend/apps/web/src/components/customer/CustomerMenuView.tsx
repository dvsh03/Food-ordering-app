'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Clock,
  Minus,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  ApiErrorCode,
  DietaryType,
  formatMoney,
  OrderType,
  type PublicMenuItemDTO,
  type PublicMenuModifierGroupDTO,
} from '@food-platform/shared';
import {
  DineInSessionTracker,
  TakeawayTokenTracker,
} from '@/components/customer/CustomerOrderTracker';
import { Badge, Button, DietaryIndicator, Modal } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import {
  buildCartLineKey,
  clearCart,
  computeCartLineUnitMinor,
  loadCart,
  saveCart,
  type CartLineItem,
  type StoredCart,
} from '@/lib/cart';
import { getOrCreateGuestDeviceToken } from '@/lib/device';
import {
  clearGuestTableSession,
  clearGuestTakeawayOrder,
  getGuestTableSession,
  getGuestTakeawayOrder,
  setGuestTableSession,
  setGuestTakeawayOrder,
} from '@/lib/guest-session';
import { createRealtimeSocket } from '@/lib/socket';

interface MenuCategoryBlock {
  id: string;
  name: string;
  sort_order: number;
  tax_slab: { id: string; name: string; total_rate_bps: number } | null;
  items: Array<
    PublicMenuItemDTO & {
      stock_mode?: string;
      stock_count?: number | null;
    }
  >;
}

interface MenuGroupBlock {
  id: string;
  name: string;
  sort_order: number;
  categories: MenuCategoryBlock[];
}

interface RestaurantHeader {
  id: string;
  slug: string;
  name: string;
  logo_url?: string | null;
  brand_color_hex?: string;
  currency_code: string;
  tax_inclusive_pricing: boolean;
  is_open_now: boolean;
  is_paused: boolean;
  pause_message: string | null;
}

interface ActiveTableSessionSummary {
  id: string;
  session_label: string;
  status: string;
  requires_join_code: boolean;
  is_stale_warning?: boolean;
}

function createAttemptUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export interface CustomerMenuViewProps {
  mode: typeof OrderType.DINE_IN | typeof OrderType.TAKEAWAY;
  tableToken?: string;
}

export function CustomerMenuView({ mode, tableToken }: CustomerMenuViewProps) {
  const [viewMode, setViewMode] = useState<'MENU' | 'TRACKER'>('MENU');
  const [restaurant, setRestaurant] = useState<RestaurantHeader | null>(null);
  const [groups, setGroups] = useState<MenuGroupBlock[]>([]);
  const [tableMeta, setTableMeta] = useState<{
    table_name: string;
    floor_name: string;
  } | null>(null);
  const [activeSessions, setActiveSessions] = useState<
    ActiveTableSessionSummary[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);

  // Active guest tracking state
  const [guestTableSession, setLocalGuestTableSession] = useState<{
    tableSessionId: string;
    guestSessionToken: string;
  } | null>(null);
  const [activeTakeawayOrder, setLocalTakeawayOrder] = useState<{
    orderId: string;
    pickupToken: string;
  } | null>(null);

  // Join Code Modal (Friend #2)
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinGuestName, setJoinGuestName] = useState('');
  const [joinLoading, setJoinLoading] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [startSeparateBill, setStartSeparateBill] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [bestsellersOnly, setBestsellersOnly] = useState(false);
  const [hideSoldOut, setHideSoldOut] = useState(false);
  const [activeCategoryId, setActiveCategoryId] = useState<string>('ALL');

  // Cart & Checkout State
  const [cart, setCart] = useState<StoredCart>({
    orderType: mode,
    tableToken: tableToken ?? null,
    tableName: null,
    items: [],
    updatedAt: new Date().toISOString(),
  });
  const [modeMismatchPrompt, setModeMismatchPrompt] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [attemptId, setAttemptId] = useState<string>(() => createAttemptUuid());
  const [checkoutName, setCheckoutName] = useState('');
  const [checkoutPhone, setCheckoutPhone] = useState('');
  const [checkoutJoinCode, setCheckoutJoinCode] = useState('');
  const [paymentChoice, setPaymentChoice] = useState<'COUNTER' | 'ONLINE'>(
    'COUNTER'
  );
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [outOfStockItemIds, setOutOfStockItemIds] = useState<string[]>([]);

  // Dish Customization Modal
  const [customizingItem, setCustomizingItem] = useState<{
    item: PublicMenuItemDTO;
    taxSlab: { id: string; name: string; total_rate_bps: number } | null;
  } | null>(null);
  const [selectedOptionsByGroup, setSelectedOptionsByGroup] = useState<
    Record<string, string[]>
  >({});
  const [cookingNote, setCookingNote] = useState('');
  const [modalQty, setModalQty] = useState(1);

  const hydrateSavedCart = useCallback(
    (tableDisplayName: string | null) => {
      const saved = loadCart();
      if (!saved) return;

      const isMismatch =
        saved.items.length > 0 &&
        (saved.orderType !== mode ||
          (mode === OrderType.DINE_IN && saved.tableToken !== tableToken));

      if (isMismatch) {
        setModeMismatchPrompt(true);
        setCart(saved);
      } else {
        setCart({
          ...saved,
          orderType: mode,
          tableToken: tableToken ?? null,
          tableName: tableDisplayName ?? saved.tableName,
        });
      }
    },
    [mode, tableToken]
  );

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setFatalError(null);

    try {
      let tableDisplayName: string | null = null;
      let resolvedSlug = '';
      if (mode === OrderType.DINE_IN && tableToken) {
        const tableRes = await apiRequest<{
          restaurant: RestaurantHeader;
          table: { id: string; table_name: string; floor_name: string };
          active_sessions: ActiveTableSessionSummary[];
        }>(`/api/v1/public/table/${encodeURIComponent(tableToken)}`);
        setRestaurant(tableRes.restaurant);
        setTableMeta(tableRes.table);
        setActiveSessions(tableRes.active_sessions ?? []);
        tableDisplayName = tableRes.table.table_name;
        resolvedSlug = tableRes.restaurant.slug;

        const storedSession = getGuestTableSession(tableToken);
        if (storedSession) {
          const stillActive = (tableRes.active_sessions ?? []).some(
            (s) => s.id === storedSession.tableSessionId
          );
          if (stillActive) {
            setLocalGuestTableSession({
              tableSessionId: storedSession.tableSessionId,
              guestSessionToken: storedSession.guestSessionToken,
            });
          } else {
            clearGuestTableSession(tableToken);
            setLocalGuestTableSession(null);
          }
        }
      } else {
        const boot = await apiRequest<{ restaurant: RestaurantHeader }>(
          '/api/v1/public/bootstrap'
        );
        setRestaurant(boot.restaurant);
        resolvedSlug = boot.restaurant.slug;
        const storedTakeaway = getGuestTakeawayOrder();
        if (storedTakeaway) setLocalTakeawayOrder(storedTakeaway);
      }

      const menuQuery = resolvedSlug
        ? `?restaurant_slug=${encodeURIComponent(resolvedSlug)}`
        : '';
      const menuRes = await apiRequest<{
        restaurant: RestaurantHeader;
        groups: MenuGroupBlock[];
      }>(`/api/v1/public/menu${menuQuery}`);
      setGroups(menuRes.groups ?? []);

      hydrateSavedCart(tableDisplayName);
    } catch (err) {
      setFatalError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to reach backend API. Make sure apps/api is running on port 4000.'
      );
    } finally {
      setLoading(false);
    }
  }, [mode, tableToken, hydrateSavedCart]);

  useEffect(() => {
    getOrCreateGuestDeviceToken();
    loadMenu();
  }, [loadMenu]);

  // Listen for live menu stock changes while browsing
  useEffect(() => {
    if (!restaurant) return;
    const socket = createRealtimeSocket({ restaurant_id: restaurant.id });
    socket.on('menu:stock_changed', () => {
      void loadMenu();
    });
    return () => {
      socket.disconnect();
    };
  }, [restaurant, loadMenu]);

  const allCategories = useMemo(
    () => groups.flatMap((g) => g.categories),
    [groups]
  );

  const visibleCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCategories
      .filter((c) => activeCategoryId === 'ALL' || c.id === activeCategoryId)
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((item) => {
          if (
            vegOnly &&
            item.dietary_type !== DietaryType.VEG &&
            item.dietary_type !== DietaryType.VEGAN &&
            item.dietary_type !== DietaryType.JAIN
          ) {
            return false;
          }
          if (bestsellersOnly && !item.is_bestseller) return false;
          if (hideSoldOut && !item.is_in_stock) return false;
          if (q) {
            const matchName = item.name.toLowerCase().includes(q);
            const matchDesc = (item.description ?? '').toLowerCase().includes(q);
            if (!matchName && !matchDesc) return false;
          }
          return true;
        }),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [allCategories, activeCategoryId, vegOnly, bestsellersOnly, hideSoldOut, searchQuery]);

  const isStoreBlocked = Boolean(
    restaurant && (!restaurant.is_open_now || restaurant.is_paused)
  );
  const currency = restaurant?.currency_code || 'INR';

  const openDishModal = (
    item: PublicMenuItemDTO,
    taxSlab: { id: string; name: string; total_rate_bps: number } | null
  ) => {
    if (isStoreBlocked || !item.is_in_stock) return;

    const initialSelections: Record<string, string[]> = {};
    for (const mg of item.modifier_groups) {
      if (mg.min_select >= 1 && mg.options.length > 0) {
        const firstAvailable = mg.options.find((o) => o.is_in_stock);
        if (firstAvailable) {
          initialSelections[mg.id] = [firstAvailable.id];
        }
      } else {
        initialSelections[mg.id] = [];
      }
    }

    setSelectedOptionsByGroup(initialSelections);
    setCookingNote('');
    setModalQty(1);
    setCustomizingItem({ item, taxSlab });
  };

  const toggleModifierOption = (
    group: PublicMenuModifierGroupDTO,
    optionId: string
  ) => {
    setSelectedOptionsByGroup((prev) => {
      const current = prev[group.id] ?? [];
      if (group.max_select === 1) {
        if (current.includes(optionId) && group.min_select === 0) {
          return { ...prev, [group.id]: [] };
        }
        return { ...prev, [group.id]: [optionId] };
      }
      if (current.includes(optionId)) {
        return { ...prev, [group.id]: current.filter((id) => id !== optionId) };
      }
      if (current.length >= group.max_select) return prev;
      return { ...prev, [group.id]: [...current, optionId] };
    });
  };

  const isSelectionValid = useMemo(() => {
    if (!customizingItem) return false;
    return customizingItem.item.modifier_groups.every((mg) => {
      const count = (selectedOptionsByGroup[mg.id] ?? []).length;
      return count >= mg.min_select && count <= mg.max_select;
    });
  }, [customizingItem, selectedOptionsByGroup]);

  const modalUnitPriceMinor = useMemo(() => {
    if (!customizingItem) return 0;
    let delta = 0;
    for (const mg of customizingItem.item.modifier_groups) {
      const chosenIds = selectedOptionsByGroup[mg.id] ?? [];
      for (const opt of mg.options) {
        if (chosenIds.includes(opt.id)) delta += opt.price_delta_minor;
      }
    }
    return customizingItem.item.base_price_minor + delta;
  }, [customizingItem, selectedOptionsByGroup]);

  const addCustomizedItemToCart = () => {
    if (!customizingItem || !isSelectionValid) return;

    const chosenSnapshots: CartLineItem['modifiers'] = [];
    const chosenIds: string[] = [];

    for (const mg of customizingItem.item.modifier_groups) {
      const ids = selectedOptionsByGroup[mg.id] ?? [];
      for (const opt of mg.options) {
        if (ids.includes(opt.id)) {
          chosenIds.push(opt.id);
          chosenSnapshots.push({
            id: opt.id,
            groupName: mg.name,
            name: opt.name,
            priceDeltaMinor: opt.price_delta_minor,
          });
        }
      }
    }

    const lineKey = buildCartLineKey(
      customizingItem.item.id,
      chosenIds,
      cookingNote
    );

    const nextItems = [...cart.items];
    const existingIdx = nextItems.findIndex((x) => x.lineKey === lineKey);

    if (existingIdx >= 0) {
      nextItems[existingIdx] = {
        ...nextItems[existingIdx],
        quantity: nextItems[existingIdx].quantity + modalQty,
      };
    } else {
      nextItems.push({
        lineKey,
        menuItemId: customizingItem.item.id,
        name: customizingItem.item.name,
        imageUrl: customizingItem.item.image_url,
        dietaryType: customizingItem.item.dietary_type,
        basePriceMinor: customizingItem.item.base_price_minor,
        quantity: modalQty,
        modifiers: chosenSnapshots,
        cookingNote: cookingNote.trim(),
        taxRateBps: customizingItem.taxSlab?.total_rate_bps ?? 500,
        taxSlabName: customizingItem.taxSlab?.name ?? 'Tax',
      });
    }

    const updatedCart: StoredCart = {
      orderType: mode,
      tableToken: tableToken ?? null,
      tableName: tableMeta?.table_name ?? null,
      items: nextItems,
      updatedAt: new Date().toISOString(),
    };
    setCart(updatedCart);
    saveCart(updatedCart);
    setAttemptId(createAttemptUuid());
    setOutOfStockItemIds([]);
    setCustomizingItem(null);
  };

  const updateCartLineQty = (lineKey: string, delta: number) => {
    const nextItems = cart.items
      .map((line) =>
        line.lineKey === lineKey
          ? { ...line, quantity: line.quantity + delta }
          : line
      )
      .filter((line) => line.quantity > 0);

    const updated: StoredCart = {
      ...cart,
      items: nextItems,
      updatedAt: new Date().toISOString(),
    };
    setCart(updated);
    saveCart(updated);
    setAttemptId(createAttemptUuid());
    setOutOfStockItemIds([]);
  };

  const handleClearCart = () => {
    clearCart();
    setCart({
      orderType: mode,
      tableToken: tableToken ?? null,
      tableName: tableMeta?.table_name ?? null,
      items: [],
      updatedAt: new Date().toISOString(),
    });
    setAttemptId(createAttemptUuid());
    setOutOfStockItemIds([]);
    setCheckoutError(null);
    setCartDrawerOpen(false);
    setModeMismatchPrompt(false);
  };

  const switchCartMode = () => {
    const updated: StoredCart = {
      ...cart,
      orderType: mode,
      tableToken: tableToken ?? null,
      tableName: tableMeta?.table_name ?? null,
      updatedAt: new Date().toISOString(),
    };
    setCart(updated);
    saveCart(updated);
    setAttemptId(createAttemptUuid());
    setModeMismatchPrompt(false);
  };

  const handleJoinTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tableToken) return;
    setJoinLoading(true);
    setJoinError(null);
    try {
      const res = await apiRequest<{
        guest_session_token: string;
        table_session_id: string;
      }>('/api/v1/public/sessions/join', {
        method: 'POST',
        body: {
          table_token: tableToken,
          join_code: joinCodeInput.trim(),
          device_token: getOrCreateGuestDeviceToken(),
          guest_name: joinGuestName.trim() || null,
        },
      });

      setGuestTableSession({
        tableToken,
        tableSessionId: res.table_session_id,
        guestSessionToken: res.guest_session_token,
        guestName: joinGuestName.trim() || undefined,
      });
      setLocalGuestTableSession({
        tableSessionId: res.table_session_id,
        guestSessionToken: res.guest_session_token,
      });
      setJoinModalOpen(false);
      setViewMode('TRACKER');
    } catch (err) {
      setJoinError(
        err instanceof ApiClientError ? err.message : 'Could not join table.'
      );
    } finally {
      setJoinLoading(false);
    }
  };

  const needsJoinCodeInCheckout =
    mode === OrderType.DINE_IN &&
    !guestTableSession &&
    !startSeparateBill &&
    activeSessions.some((s) => s.requires_join_code);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    setOutOfStockItemIds([]);

    if (mode === OrderType.TAKEAWAY) {
      if (checkoutName.trim().length < 2) {
        setCheckoutError('Please enter your name for pickup.');
        return;
      }
      if (checkoutPhone.trim().length < 7) {
        setCheckoutError('Please enter a valid phone number.');
        return;
      }
    }

    if (needsJoinCodeInCheckout && !/^\d{4}$/.test(checkoutJoinCode.trim())) {
      setCheckoutError(
        'Enter the 4-digit Join Code from your friend at the table, or toggle "Start Separate Bill".'
      );
      return;
    }

    const deviceToken = getOrCreateGuestDeviceToken();
    setSubmittingOrder(true);

    try {
      const payload = {
        order_type: mode,
        ...(mode === OrderType.DINE_IN
          ? {
              table_token: tableToken,
              ...(guestTableSession
                ? { table_session_id: guestTableSession.tableSessionId }
                : {}),
              ...(needsJoinCodeInCheckout
                ? { join_code: checkoutJoinCode.trim() }
                : {}),
              ...(startSeparateBill ? { start_separate_bill: true } : {}),
              guest_name: checkoutName.trim() || null,
            }
          : {
              customer_name: checkoutName.trim(),
              customer_phone: checkoutPhone.trim(),
              payment_choice: paymentChoice,
            }),
        device_token: deviceToken,
        attempt_id: attemptId,
        items: cart.items.map((line) => ({
          menu_item_id: line.menuItemId,
          quantity: line.quantity,
          modifier_option_ids: line.modifiers.map((m) => m.id),
          cooking_note: line.cookingNote || null,
        })),
      };

      const res = await apiRequest<{
        order: {
          id: string;
          table_session_id: string | null;
          pickup_token: string | null;
        };
        guest_session_token?: string;
      }>('/api/v1/orders', {
        method: 'POST',
        body: payload,
      });

      clearCart();
      setCart({
        orderType: mode,
        tableToken: tableToken ?? null,
        tableName: tableMeta?.table_name ?? null,
        items: [],
        updatedAt: new Date().toISOString(),
      });
      setAttemptId(createAttemptUuid());
      setCartDrawerOpen(false);
      setStartSeparateBill(false);

      const resolvedGuestToken =
        res.guest_session_token || guestTableSession?.guestSessionToken;
      if (
        mode === OrderType.DINE_IN &&
        tableToken &&
        res.order.table_session_id &&
        resolvedGuestToken
      ) {
        setGuestTableSession({
          tableToken,
          tableSessionId: res.order.table_session_id,
          guestSessionToken: resolvedGuestToken,
          guestName: checkoutName.trim() || undefined,
        });
        setLocalGuestTableSession({
          tableSessionId: res.order.table_session_id,
          guestSessionToken: resolvedGuestToken,
        });
        setViewMode('TRACKER');
      } else if (mode === OrderType.TAKEAWAY) {
        const takeawayInfo = {
          orderId: res.order.id,
          pickupToken: res.order.pickup_token || 'Token',
        };
        setGuestTakeawayOrder(takeawayInfo);
        setLocalTakeawayOrder(takeawayInfo);
        setViewMode('TRACKER');
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setCheckoutError(err.message);
        if (
          err.code === ApiErrorCode.ITEM_OUT_OF_STOCK &&
          Array.isArray(err.details)
        ) {
          const ids = (err.details as Array<{ menu_item_id?: string }>)
            .map((d) => d.menu_item_id)
            .filter((x): x is string => Boolean(x));
          setOutOfStockItemIds(ids);
        }
      } else {
        setCheckoutError('Failed to submit order. Please try again.');
      }
    } finally {
      setSubmittingOrder(false);
    }
  };

  const cartItemCount = cart.items.reduce((sum, i) => sum + i.quantity, 0);
  const cartSubtotalMinor = cart.items.reduce(
    (sum, i) => sum + computeCartLineUnitMinor(i) * i.quantity,
    0
  );

  if (fatalError) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
        <AlertTriangle className="h-10 w-10 text-amber-500" />
        <h1 className="mt-3 text-xl font-bold text-slate-900">
          {mode === OrderType.DINE_IN
            ? 'Table / Store Unavailable'
            : 'Menu Unavailable'}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{fatalError}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/">
            <Button variant="outline">Go to Home</Button>
          </Link>
          <Link href="/admin/register">
            <Button>Owner Setup</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (viewMode === 'TRACKER') {
    if (mode === OrderType.DINE_IN && guestTableSession) {
      return (
        <DineInSessionTracker
          sessionId={guestTableSession.tableSessionId}
          guestSessionToken={guestTableSession.guestSessionToken}
          onOrderMore={() => {
            setViewMode('MENU');
            void loadMenu();
          }}
          onSessionClosed={() => {
            if (tableToken) clearGuestTableSession(tableToken);
            setLocalGuestTableSession(null);
            setViewMode('MENU');
            void loadMenu();
          }}
        />
      );
    }

    if (mode === OrderType.TAKEAWAY && activeTakeawayOrder) {
      return (
        <TakeawayTokenTracker
          orderId={activeTakeawayOrder.orderId}
          onOrderAnother={() => {
            clearGuestTakeawayOrder();
            setLocalTakeawayOrder(null);
            setViewMode('MENU');
            void loadMenu();
          }}
        />
      );
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      {/* Top Restaurant Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-3xl px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={mode === OrderType.DINE_IN ? 'brand' : 'info'}>
                  {mode === OrderType.DINE_IN
                    ? `Ordering for: ${tableMeta?.table_name ?? 'Table'}${
                        tableMeta?.floor_name ? ` (${tableMeta.floor_name})` : ''
                      }`
                    : 'Takeaway — Self Pickup'}
                </Badge>
              </div>
              <h1 className="mt-1 truncate text-lg font-bold text-slate-900">
                {restaurant?.name ?? 'Loading Menu...'}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {mode === OrderType.DINE_IN && guestTableSession && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setViewMode('TRACKER')}
                >
                  <Receipt className="h-3.5 w-3.5" />
                  Table Hub
                </Button>
              )}
              {mode === OrderType.TAKEAWAY && activeTakeawayOrder && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setViewMode('TRACKER')}
                >
                  Token {activeTakeawayOrder.pickupToken}
                </Button>
              )}
              <Link
                href="/"
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                Switch
              </Link>
            </div>
          </div>

          {isStoreBlocked && (
            <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              {restaurant?.is_paused
                ? restaurant.pause_message ||
                  'Kitchen paused orders temporarily — Menu is View-Only right now.'
                : 'Kitchen is currently closed — Menu is View-Only right now.'}
            </div>
          )}

          {/* Friend Join Prompt if table already has an OPEN session */}
          {mode === OrderType.DINE_IN &&
            !guestTableSession &&
            activeSessions.some((s) => s.requires_join_code) && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs text-sky-900">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 shrink-0 text-sky-700" />
                  <span>
                    This table has an active meal. Join your friend&apos;s tab
                    with the 4-digit code or start a separate bill.
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setJoinError(null);
                    setJoinModalOpen(true);
                  }}
                >
                  Enter Join Code
                </Button>
              </div>
            )}

          {/* Search & Dietary Filters */}
          <div className="mt-3 flex flex-col gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dishes..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand focus:bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setVegOnly((v) => !v)}
                className={[
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium',
                  vegOnly
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-600',
                ].join(' ')}
              >
                <DietaryIndicator dietaryType="VEG" />
                Veg Only
              </button>
              <button
                type="button"
                onClick={() => setBestsellersOnly((v) => !v)}
                className={[
                  'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium',
                  bestsellersOnly
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-slate-200 bg-white text-slate-600',
                ].join(' ')}
              >
                <Sparkles className="h-3 w-3" />
                Bestsellers
              </button>
              <button
                type="button"
                onClick={() => setHideSoldOut((v) => !v)}
                className={[
                  'rounded-full border px-3 py-1 text-xs font-medium',
                  hideSoldOut
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600',
                ].join(' ')}
              >
                Hide Sold Out
              </button>
            </div>

            {allCategories.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setActiveCategoryId('ALL')}
                  className={[
                    'shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold',
                    activeCategoryId === 'ALL'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700',
                  ].join(' ')}
                >
                  All
                </button>
                {allCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategoryId(cat.id)}
                    className={[
                      'shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold',
                      activeCategoryId === cat.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700',
                    ].join(' ')}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Menu Content */}
      <main className="mx-auto max-w-3xl space-y-6 px-4 pt-5">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading fresh menu...
          </div>
        ) : visibleCategories.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No dishes match your filters.
          </div>
        ) : (
          visibleCategories.map((cat) => (
            <section key={cat.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  {cat.name}
                </h2>
                <span className="text-xs text-slate-400">
                  {cat.items.length} item(s)
                </span>
              </div>

              <div className="space-y-3">
                {cat.items.map((item) => {
                  const disabled = isStoreBlocked || !item.is_in_stock;
                  return (
                    <div
                      key={item.id}
                      className={[
                        'flex items-start justify-between gap-3 rounded-2xl border bg-white p-4 shadow-sm',
                        !item.is_in_stock
                          ? 'border-slate-200 opacity-65'
                          : 'border-slate-200',
                      ].join(' ')}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <DietaryIndicator dietaryType={item.dietary_type} />
                          {item.is_bestseller && (
                            <Badge variant="brand">Bestseller</Badge>
                          )}
                          {!item.is_in_stock && (
                            <Badge variant="danger">Sold Out</Badge>
                          )}
                        </div>

                        <h3 className="mt-1.5 text-base font-semibold text-slate-900">
                          {item.name}
                        </h3>
                        <p className="mt-0.5 text-sm font-bold text-slate-900">
                          {formatMoney(item.base_price_minor, currency)}
                        </p>
                        {item.description && (
                          <p className="mt-1 text-xs leading-relaxed text-slate-500">
                            {item.description}
                          </p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />~
                            {item.prep_time_minutes} mins
                          </span>
                          {item.allergen_tags.length > 0 && (
                            <span>
                              Allergens: {item.allergen_tags.join(', ')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-2">
                        {item.image_url && (
                          <img
                            src={item.image_url}
                            alt={item.name}
                            className="h-20 w-20 rounded-xl object-cover"
                          />
                        )}
                        <Button
                          size="sm"
                          variant={disabled ? 'outline' : 'primary'}
                          disabled={disabled}
                          onClick={() => openDishModal(item, cat.tax_slab)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {!item.is_in_stock ? 'Sold Out' : 'Add'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </main>

      {/* Sticky Bottom Cart Bar */}
      {cartItemCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {cartItemCount} item{cartItemCount > 1 ? 's' : ''} in cart
              </p>
              <p className="text-base font-bold text-slate-900">
                {formatMoney(cartSubtotalMinor, currency)}{' '}
                <span className="text-xs font-normal text-slate-500">
                  {restaurant?.tax_inclusive_pricing
                    ? '(incl. taxes)'
                    : '+ taxes'}
                </span>
              </p>
            </div>
            <Button
              onClick={() => {
                setCheckoutError(null);
                setCartDrawerOpen(true);
              }}
            >
              <ShoppingBag className="h-4 w-4" />
              Review &amp; Order
            </Button>
          </div>
        </div>
      )}

      {/* Dish Customization Bottom Sheet */}
      <Modal
        open={Boolean(customizingItem)}
        onClose={() => setCustomizingItem(null)}
        title={customizingItem?.item.name}
        subtitle={customizingItem?.item.description ?? undefined}
        footer={
          customizingItem && (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center rounded-xl border border-slate-300 bg-white">
                <button
                  type="button"
                  onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                  className="p-2 text-slate-700 hover:bg-slate-50"
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-8 text-center text-sm font-semibold">
                  {modalQty}
                </span>
                <button
                  type="button"
                  onClick={() => setModalQty((q) => Math.min(20, q + 1))}
                  className="p-2 text-slate-700 hover:bg-slate-50"
                  aria-label="Increase quantity"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <Button
                className="flex-1"
                disabled={!isSelectionValid}
                onClick={addCustomizedItemToCart}
              >
                Add to Cart —{' '}
                {formatMoney(modalUnitPriceMinor * modalQty, currency)}
              </Button>
            </div>
          )
        }
      >
        {customizingItem && (
          <div className="space-y-5">
            {customizingItem.item.modifier_groups.map((mg) => {
              const selected = selectedOptionsByGroup[mg.id] ?? [];
              const isRequired = mg.min_select >= 1;
              return (
                <div key={mg.id} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {mg.name}
                    </h3>
                    <Badge variant={isRequired ? 'warning' : 'neutral'}>
                      {isRequired
                        ? `Required · Pick ${mg.min_select}`
                        : `Optional · Up to ${mg.max_select}`}
                    </Badge>
                  </div>

                  <div className="space-y-1.5">
                    {mg.options.map((opt) => {
                      const isChosen = selected.includes(opt.id);
                      return (
                        <label
                          key={opt.id}
                          className={[
                            'flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm',
                            !opt.is_in_stock
                              ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-50'
                              : isChosen
                                ? 'border-brand bg-brand-soft/60'
                                : 'border-slate-200 bg-white',
                          ].join(' ')}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type={mg.max_select === 1 ? 'radio' : 'checkbox'}
                              name={`mg-${mg.id}`}
                              disabled={!opt.is_in_stock}
                              checked={isChosen}
                              onChange={() => toggleModifierOption(mg, opt.id)}
                              className="text-brand focus:ring-brand"
                            />
                            <span className="font-medium text-slate-800">
                              {opt.name}
                              {!opt.is_in_stock && ' (Sold Out)'}
                            </span>
                          </div>
                          <span className="text-xs font-semibold text-slate-600">
                            {opt.price_delta_minor > 0
                              ? `+${formatMoney(opt.price_delta_minor, currency)}`
                              : 'Included'}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <div>
              <label
                htmlFor="cooking-note"
                className="block text-sm font-semibold text-slate-900"
              >
                Special Cooking Instructions (Optional)
              </label>
              <input
                id="cooking-note"
                type="text"
                maxLength={120}
                value={cookingNote}
                onChange={(e) => setCookingNote(e.target.value)}
                placeholder="e.g. Less spicy, no onions, allergy note..."
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-brand"
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Cart & Checkout Modal */}
      <Modal
        open={cartDrawerOpen}
        onClose={() => setCartDrawerOpen(false)}
        title="Review & Place Order"
        subtitle={
          mode === OrderType.DINE_IN
            ? `${tableMeta?.table_name ?? 'Table'} · Pay at end of meal`
            : 'Takeaway · Pay upfront to get your Pickup Token'
        }
        footer={
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm font-bold text-slate-900">
              <span>Estimated Subtotal</span>
              <span>{formatMoney(cartSubtotalMinor, currency)}</span>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={handleClearCart}>
                <Trash2 className="h-4 w-4" />
                Clear
              </Button>
              <Button
                type="submit"
                form="checkout-form"
                fullWidth
                isLoading={submittingOrder}
                disabled={isStoreBlocked || cart.items.length === 0}
              >
                Place Order
              </Button>
            </div>
          </div>
        }
      >
        <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-4">
          {checkoutError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {checkoutError}
            </div>
          )}

          <div className="space-y-2.5">
            {cart.items.map((line) => {
              const isOos = outOfStockItemIds.includes(line.menuItemId);
              return (
                <div
                  key={line.lineKey}
                  className={[
                    'flex items-start justify-between gap-3 rounded-xl border p-3',
                    isOos
                      ? 'border-rose-300 bg-rose-50'
                      : 'border-slate-200 bg-white',
                  ].join(' ')}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <DietaryIndicator dietaryType={line.dietaryType} />
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {line.name}
                      </p>
                      {isOos && <Badge variant="danger">Sold Out</Badge>}
                    </div>
                    {line.modifiers.length > 0 && (
                      <p className="mt-0.5 text-xs text-slate-500">
                        {line.modifiers.map((m) => m.name).join(', ')}
                      </p>
                    )}
                    {line.cookingNote && (
                      <p className="mt-0.5 text-xs italic text-amber-700">
                        Note: {line.cookingNote}
                      </p>
                    )}
                    <p className="mt-1 text-xs font-semibold text-slate-700">
                      {formatMoney(
                        computeCartLineUnitMinor(line) * line.quantity,
                        currency
                      )}
                    </p>
                  </div>

                  <div className="flex items-center rounded-lg border border-slate-300 bg-white">
                    <button
                      type="button"
                      onClick={() => updateCartLineQty(line.lineKey, -1)}
                      className="p-1.5 text-slate-700 hover:bg-slate-50"
                      aria-label="Decrease item"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-7 text-center text-xs font-bold">
                      {line.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartLineQty(line.lineKey, 1)}
                      className="p-1.5 text-slate-700 hover:bg-slate-50"
                      aria-label="Increase item"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {mode === OrderType.DINE_IN ? (
            <div className="space-y-3 border-t border-slate-200 pt-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Your First Name (Optional — helps identify your items on a
                  shared table)
                </label>
                <input
                  type="text"
                  value={checkoutName}
                  onChange={(e) => setCheckoutName(e.target.value)}
                  placeholder="e.g. Rahul"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {!guestTableSession &&
                activeSessions.some((s) => s.requires_join_code) && (
                  <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3">
                    <label className="flex items-center gap-2 text-xs font-medium text-sky-900">
                      <input
                        type="checkbox"
                        checked={startSeparateBill}
                        onChange={(e) => setStartSeparateBill(e.target.checked)}
                        className="rounded border-slate-300 text-brand"
                      />
                      Start a separate bill at this table (requires staff
                      approval)
                    </label>
                    {!startSeparateBill && (
                      <div>
                        <label className="block text-xs font-medium text-sky-900">
                          4-Digit Join Code from Friend *
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          value={checkoutJoinCode}
                          onChange={(e) =>
                            setCheckoutJoinCode(
                              e.target.value.replace(/\D/g, '').slice(0, 4)
                            )
                          }
                          placeholder="4829"
                          className="mt-1 w-32 rounded-xl border border-sky-300 bg-white px-3 py-1.5 font-mono text-sm tracking-widest"
                        />
                      </div>
                    )}
                  </div>
                )}
            </div>
          ) : (
            <div className="space-y-3 border-t border-slate-200 pt-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    value={checkoutName}
                    onChange={(e) => setCheckoutName(e.target.value)}
                    placeholder="e.g. Arjun"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    value={checkoutPhone}
                    onChange={(e) => setCheckoutPhone(e.target.value)}
                    placeholder="9876543210"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700">
                  Payment Method
                </p>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentChoice('COUNTER')}
                    className={[
                      'rounded-xl border px-3 py-2 text-xs font-semibold',
                      paymentChoice === 'COUNTER'
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-slate-200 bg-white text-slate-700',
                    ].join(' ')}
                  >
                    Pay at Counter
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentChoice('ONLINE')}
                    className={[
                      'rounded-xl border px-3 py-2 text-xs font-semibold',
                      paymentChoice === 'ONLINE'
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-slate-200 bg-white text-slate-700',
                    ].join(' ')}
                  >
                    Pay Online (Test)
                  </button>
                </div>
              </div>
            </div>
          )}
        </form>
      </Modal>

      {/* Friend Join Code Modal */}
      <Modal
        open={joinModalOpen}
        onClose={() => setJoinModalOpen(false)}
        title={`Join ${tableMeta?.table_name ?? 'Table'} Bill`}
        subtitle="Ask your friend at the table for the 4-digit Join Code shown on their phone."
      >
        <form onSubmit={handleJoinTable} className="space-y-4">
          {joinError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {joinError}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700">
              4-Digit Join Code *
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={joinCodeInput}
              onChange={(e) =>
                setJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              placeholder="4829"
              required
              className="mt-1 w-36 rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-lg tracking-widest"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Your First Name (Optional)
            </label>
            <input
              type="text"
              value={joinGuestName}
              onChange={(e) => setJoinGuestName(e.target.value)}
              placeholder="e.g. Meera"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setJoinModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={joinLoading}
              disabled={joinCodeInput.length !== 4}
            >
              Join Table
            </Button>
          </div>
        </form>
      </Modal>

      {/* Mode Mismatch Guard Modal */}
      <Modal
        open={modeMismatchPrompt}
        onClose={() => setModeMismatchPrompt(false)}
        title="Switch Ordering Mode?"
        subtitle={`Your saved cart currently has ${cart.items.length} item(s) from ${
          cart.orderType === OrderType.TAKEAWAY
            ? 'Takeaway'
            : cart.tableName || 'another table'
        }.`}
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={handleClearCart}>
            Clear Cart &amp; Start Fresh
          </Button>
          <Button onClick={switchCartMode}>Keep Items &amp; Switch Here</Button>
        </div>
      </Modal>
    </div>
  );
}
