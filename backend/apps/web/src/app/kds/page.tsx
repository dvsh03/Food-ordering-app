'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ChefHat,
  History,
  Lock,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  OrderItemKitchenStatus,
  OrderStatus,
  OrderType,
  type PublicMenuItemDTO,
} from '@food-platform/shared';
import { Badge, Button, Modal } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { getAdminSession } from '@/lib/admin-auth';
import { playOrderChime, unlockAudioChime } from '@/lib/audio';
import { createRealtimeSocket } from '@/lib/socket';

interface KdsStation {
  id: string;
  name: string;
  sort_order: number;
}

interface KdsTicketItem {
  id: string;
  menu_item_id: string;
  menu_group_id: string;
  item_name_snapshot: string;
  quantity: number;
  cooking_note: string | null;
  kitchen_status: string;
  modifiers: Array<{
    id: string;
    group_name_snapshot: string;
    option_name_snapshot: string;
  }>;
}

interface KdsTicket {
  id: string;
  order_number: string;
  order_type: string;
  round_number: number | null;
  pickup_token: string | null;
  customer_name: string | null;
  status: string;
  cancel_request_status: string;
  cancel_request_reason: string | null;
  sent_to_kitchen_at: string;
  ready_at: string | null;
  completed_at: string | null;
  tables: Array<{ id: string; table_name: string; floor_name: string }>;
  items: KdsTicketItem[];
}

interface KdsTicketsResponse {
  restaurant_id?: string;
  stations: KdsStation[];
  active_tickets: KdsTicket[];
  completed_tickets: KdsTicket[];
}

function getElapsedMinutes(isoDate: string, nowMs: number): number {
  const diff = nowMs - new Date(isoDate).getTime();
  return Math.max(0, Math.floor(diff / 60000));
}

function formatTimer(isoDate: string, nowMs: number): string {
  const totalSec = Math.max(
    0,
    Math.floor((nowMs - new Date(isoDate).getTime()) / 1000)
  );
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function KdsPage() {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [actorName, setActorName] = useState<string>('Kitchen');
  const [stations, setStations] = useState<KdsStation[]>([]);
  const [selectedStationId, setSelectedStationId] = useState<string>('');
  const [activeTickets, setActiveTickets] = useState<KdsTicket[]>([]);
  const [completedTickets, setCompletedTickets] = useState<KdsTicket[]>([]);

  const [socketLive, setSocketLive] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Recall drawer & Quick 86 modal
  const [recallOpen, setRecallOpen] = useState(false);
  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [menuItemsForStock, setMenuItemsForStock] = useState<PublicMenuItemDTO[]>(
    []
  );
  const [stockSearch, setStockSearch] = useState('');

  const prevTicketIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const staffRaw = window.sessionStorage.getItem('dineflow_staff_pin_session');
    if (staffRaw) {
      try {
        const parsed = JSON.parse(staffRaw) as {
          staffSessionToken: string;
          staff: { full_name: string };
        };
        setAuthToken(parsed.staffSessionToken);
        setActorName(parsed.staff.full_name);
        return;
      } catch {
        // Ignore parse error
      }
    }

    const admin = getAdminSession();
    if (admin) {
      setAuthToken(admin.accessToken);
      setActorName(admin.staff.full_name);
    }
  }, []);

  const fetchTickets = useCallback(async () => {
    if (!authToken) return;
    try {
      const query = selectedStationId
        ? `?station_id=${encodeURIComponent(selectedStationId)}`
        : '';
      const res = await apiRequest<KdsTicketsResponse>(
        `/api/v1/kds/tickets${query}`,
        { bearerToken: authToken }
      );

      const nextIds = new Set(res.active_tickets.map((t) => t.id));
      let hasNewTicket = false;
      for (const id of nextIds) {
        if (!prevTicketIdsRef.current.has(id)) {
          hasNewTicket = true;
          break;
        }
      }
      if (hasNewTicket && prevTicketIdsRef.current.size > 0 && soundEnabled) {
        playOrderChime();
      }
      prevTicketIdsRef.current = nextIds;

      if (res.restaurant_id) {
        setRestaurantId(res.restaurant_id);
      }
      setStations(res.stations ?? []);
      setActiveTickets(res.active_tickets ?? []);
      setCompletedTickets(res.completed_tickets ?? []);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not reach KDS API (is apps/api running?).'
      );
    }
  }, [authToken, selectedStationId, soundEnabled]);

  useEffect(() => {
    if (!authToken) return;
    void fetchTickets();

    const socket = createRealtimeSocket({ token: authToken });
    socket.on('connect', () => setSocketLive(true));
    socket.on('disconnect', () => setSocketLive(false));
    socket.on('kds:ticket_created', () => {
      if (soundEnabled) playOrderChime();
      void fetchTickets();
    });
    socket.on('kds:item_updated', () => void fetchTickets());

    const pollTimer = setInterval(() => void fetchTickets(), 5000);
    const clockTimer = setInterval(() => setNowMs(Date.now()), 1000);

    return () => {
      socket.disconnect();
      clearInterval(pollTimer);
      clearInterval(clockTimer);
    };
  }, [authToken, fetchTickets, soundEnabled]);

  const updateOrderStatus = async (
    orderId: string,
    status: 'COOKING' | 'READY' | 'SERVED_OR_PICKED_UP' | 'RECALL'
  ) => {
    if (!authToken) return;
    setBusyId(orderId);
    setError(null);
    try {
      await apiRequest(`/api/v1/kds/orders/${orderId}/status`, {
        method: 'PATCH',
        bearerToken: authToken,
        body: { status },
      });
      await fetchTickets();
      if (status === 'RECALL') setRecallOpen(false);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to update ticket status.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const advanceItemStatus = async (item: KdsTicketItem) => {
    if (!authToken) return;
    const nextStatus =
      item.kitchen_status === OrderItemKitchenStatus.QUEUED
        ? 'COOKING'
        : item.kitchen_status === OrderItemKitchenStatus.COOKING
          ? 'READY'
          : item.kitchen_status === OrderItemKitchenStatus.READY
            ? 'SERVED'
            : null;
    if (!nextStatus) return;

    setBusyId(item.id);
    try {
      await apiRequest(`/api/v1/kds/order-items/${item.id}/status`, {
        method: 'PATCH',
        bearerToken: authToken,
        body: { kitchen_status: nextStatus },
      });
      await fetchTickets();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Item update failed.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const openStockModal = async () => {
    setStockModalOpen(true);
    try {
      const query = restaurantId
        ? `?restaurant_id=${encodeURIComponent(restaurantId)}`
        : '';
      const res = await apiRequest<{
        groups: Array<{
          categories: Array<{ items: PublicMenuItemDTO[] }>;
        }>;
      }>(`/api/v1/public/menu${query}`);
      const flat = res.groups.flatMap((g) =>
        g.categories.flatMap((c) => c.items)
      );
      setMenuItemsForStock(flat);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not load menu items.'
      );
    }
  };

  const toggleItemStock = async (item: PublicMenuItemDTO) => {
    if (!authToken) return;
    setBusyId(item.id);
    try {
      await apiRequest(`/api/v1/kds/items/${item.id}/stock`, {
        method: 'PATCH',
        bearerToken: authToken,
        body: { is_in_stock: !item.is_in_stock },
      });
      setMenuItemsForStock((prev) =>
        prev.map((x) =>
          x.id === item.id ? { ...x, is_in_stock: !x.is_in_stock } : x
        )
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Stock toggle failed.'
      );
    } finally {
      setBusyId(null);
    }
  };

  if (!authToken) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center">
          <Lock className="mx-auto h-10 w-10 text-amber-400" />
          <h1 className="mt-3 text-xl font-bold">Kitchen Display Locked</h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Unlock via a registered Counter/Kitchen PIN on Staff Tablet or sign
            in as Owner/Manager first.
          </p>
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link href="/staff">
              <Button>Unlock via Staff PIN</Button>
            </Link>
            <Link href="/admin/login">
              <Button variant="outline">Owner Login</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top KDS Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ChefHat className="h-6 w-6 text-emerald-400" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white">
                  Kitchen Display (KDS)
                </h1>
                <Badge variant={socketLive ? 'success' : 'warning'}>
                  {socketLive ? 'Live' : 'Polling 5s'}
                </Badge>
              </div>
              <p className="text-xs text-slate-400">
                Operator: {actorName} · {activeTickets.length} active ticket(s)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!soundEnabled) unlockAudioChime();
                setSoundEnabled((s) => !s);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-400" />
              )}
              {soundEnabled ? 'Sound On' : 'Muted'}
            </button>

            <Button variant="outline" size="sm" onClick={openStockModal}>
              86 / Out of Stock
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setRecallOpen(true)}
            >
              <History className="h-4 w-4" />
              Recall ({completedTickets.length})
            </Button>

            <button
              type="button"
              onClick={() => void fetchTickets()}
              aria-label="Refresh kitchen tickets"
              title="Refresh kitchen tickets"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700"
            >
              <RefreshCw className="h-4 w-4" />
            </button>

            <Link href="/staff">
              <Button variant="outline" size="sm">
                Staff POS
              </Button>
            </Link>
          </div>
        </div>

        {/* Station Filter Bar */}
        <div className="mx-auto mt-3 flex max-w-7xl gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedStationId('')}
            className={[
              'shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold',
              selectedStationId === ''
                ? 'bg-brand text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700',
            ].join(' ')}
          >
            All Stations
          </button>
          {stations.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setSelectedStationId(st.id)}
              className={[
                'shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold',
                selectedStationId === st.id
                  ? 'bg-brand text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700',
              ].join(' ')}
            >
              {st.name}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-4 sm:p-6">
        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {activeTickets.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-12 text-center">
            <ChefHat className="mx-auto h-10 w-10 text-slate-600" />
            <p className="mt-3 text-base font-semibold text-slate-300">
              All caught up — no active kitchen tickets right now.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Approved Dine-In rounds and paid Takeaway orders appear here
              automatically.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activeTickets.map((ticket) => {
              const elapsedMins = getElapsedMinutes(
                ticket.sent_to_kitchen_at,
                nowMs
              );
              const timerStr = formatTimer(ticket.sent_to_kitchen_at, nowMs);
              const slaColor =
                elapsedMins >= 20
                  ? 'bg-rose-600 text-white animate-pulse'
                  : elapsedMins >= 10
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-emerald-600 text-white';

              const isTakeaway = ticket.order_type === OrderType.TAKEAWAY;
              const title = isTakeaway
                ? `TAKEAWAY ${ticket.pickup_token || ticket.order_number}`
                : `${ticket.tables.map((t) => t.table_name).join(' + ') || 'TABLE'} · Round ${ticket.round_number ?? 1}`;

              return (
                <article
                  key={ticket.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-lg"
                >
                  <div>
                    <div
                      className={[
                        'flex items-center justify-between px-4 py-3',
                        isTakeaway ? 'bg-sky-700' : 'bg-orange-600',
                      ].join(' ')}
                    >
                      <div>
                        <p className="text-base font-extrabold tracking-wide text-white">
                          {title}
                        </p>
                        <p className="text-xs text-white/85">
                          {ticket.order_number}
                          {ticket.customer_name
                            ? ` · ${ticket.customer_name}`
                            : ''}
                        </p>
                      </div>
                      <span
                        className={[
                          'rounded-lg px-2.5 py-1 font-mono text-sm font-bold',
                          slaColor,
                        ].join(' ')}
                      >
                        {timerStr}
                      </span>
                    </div>

                    {ticket.cancel_request_status === 'PENDING' && (
                      <div className="flex items-center gap-2 bg-amber-500/20 px-4 py-2 text-xs font-semibold text-amber-300">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        Guest requested cancel — confirm with Manager before
                        plating!
                      </div>
                    )}

                    <ul className="divide-y divide-slate-800 px-4 py-2">
                      {ticket.items.map((item) => (
                        <li key={item.id} className="py-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p
                                className={[
                                  'text-lg font-bold leading-snug',
                                  item.kitchen_status === 'READY' ||
                                  item.kitchen_status === 'SERVED'
                                    ? 'text-emerald-400 line-through'
                                    : 'text-white',
                                ].join(' ')}
                              >
                                {item.quantity}x {item.item_name_snapshot}
                              </p>
                              {item.modifiers.length > 0 && (
                                <p className="mt-0.5 text-sm text-slate-300">
                                  {item.modifiers
                                    .map((m) => `+ ${m.option_name_snapshot}`)
                                    .join(' · ')}
                                </p>
                              )}
                              {item.cooking_note && (
                                <p className="mt-1.5 inline-block rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide text-slate-950">
                                  NOTE: {item.cooking_note}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={
                                busyId === item.id ||
                                item.kitchen_status === 'SERVED'
                              }
                              onClick={() => advanceItemStatus(item)}
                              className={[
                                'shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold',
                                item.kitchen_status === 'READY'
                                  ? 'bg-emerald-600 text-white'
                                  : item.kitchen_status === 'COOKING'
                                    ? 'bg-amber-500 text-slate-950'
                                    : item.kitchen_status === 'SERVED'
                                      ? 'bg-slate-800 text-slate-400'
                                      : 'bg-slate-700 text-slate-100 hover:bg-slate-600',
                              ].join(' ')}
                            >
                              {item.kitchen_status}
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-slate-800 bg-slate-950/60 p-3">
                    {ticket.status === OrderStatus.SENT_TO_KITCHEN && (
                      <Button
                        fullWidth
                        isLoading={busyId === ticket.id}
                        onClick={() =>
                          updateOrderStatus(ticket.id, 'COOKING')
                        }
                      >
                        Start Cooking
                      </Button>
                    )}

                    {ticket.status === OrderStatus.COOKING && (
                      <Button
                        fullWidth
                        variant="secondary"
                        className="bg-emerald-600 hover:bg-emerald-700"
                        isLoading={busyId === ticket.id}
                        onClick={() => updateOrderStatus(ticket.id, 'READY')}
                      >
                        Mark All Ready
                      </Button>
                    )}

                    {ticket.status === OrderStatus.READY && (
                      <>
                        <Button
                          className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                          isLoading={busyId === ticket.id}
                          onClick={() =>
                            updateOrderStatus(
                              ticket.id,
                              'SERVED_OR_PICKED_UP'
                            )
                          }
                        >
                          {isTakeaway ? 'Handed Over' : 'Mark Served'}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => updateOrderStatus(ticket.id, 'RECALL')}
                        >
                          <RotateCcw className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Recall Completed Tickets Modal */}
      <Modal
        open={recallOpen}
        onClose={() => setRecallOpen(false)}
        title="Recall Completed Tickets"
        subtitle="Accidental bump? Restore any recent ticket back to Active Kitchen with its original timer."
      >
        <div className="space-y-3">
          {completedTickets.length === 0 ? (
            <p className="text-sm text-slate-500">
              No recently completed tickets to recall.
            </p>
          ) : (
            completedTickets.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-slate-900"
              >
                <div>
                  <p className="text-sm font-bold">
                    {t.order_type === OrderType.TAKEAWAY
                      ? `Takeaway ${t.pickup_token}`
                      : `${t.tables.map((x) => x.table_name).join(' + ')} · ${t.order_number}`}
                  </p>
                  <p className="text-xs text-slate-500">
                    {t.items
                      .map((i) => `${i.quantity}x ${i.item_name_snapshot}`)
                      .join(', ')}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={busyId === t.id}
                  onClick={() => updateOrderStatus(t.id, 'RECALL')}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Recall
                </Button>
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Quick 86 / Sold Out Modal */}
      <Modal
        open={stockModalOpen}
        onClose={() => setStockModalOpen(false)}
        title="Quick 86 / Out of Stock Toggle"
        subtitle="Flip an item Sold Out immediately—open customer QR menus update live."
      >
        <div className="space-y-3 text-slate-900">
          <input
            type="text"
            value={stockSearch}
            onChange={(e) => setStockSearch(e.target.value)}
            placeholder="Search dish name..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {menuItemsForStock
              .filter(
                (i) =>
                  !stockSearch.trim() ||
                  i.name.toLowerCase().includes(stockSearch.toLowerCase())
              )
              .map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2"
                >
                  <span className="text-sm font-medium">{item.name}</span>
                  <Button
                    size="sm"
                    variant={item.is_in_stock ? 'danger' : 'primary'}
                    isLoading={busyId === item.id}
                    onClick={() => toggleItemStock(item)}
                  >
                    {item.is_in_stock ? 'Mark Sold Out' : 'Mark In Stock'}
                  </Button>
                </div>
              ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
