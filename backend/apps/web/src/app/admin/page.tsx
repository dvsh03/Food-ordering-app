'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  CheckCircle2,
  Clock,
  QrCode,
  ReceiptText,
  RefreshCw,
  Settings,
  ShieldAlert,
  TrendingUp,
  UtensilsCrossed,
} from 'lucide-react';
import { formatMoney } from '@food-platform/shared';
import { Badge, Button } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { clearAdminSession, getAdminSession } from '@/lib/admin-auth';
import { todayIsoDate } from '@/lib/admin-csv';

interface RestaurantOverview {
  id: string;
  name: string;
  is_paused: boolean;
  currency_code: string;
  tax_inclusive_pricing: boolean;
}

interface DailyClosingPayload {
  date: string;
  currency_code: string;
  totals: {
    invoice_count: number;
    gross_subtotal_minor: number;
    discount_total_minor: number;
    grand_total_minor: number;
    refunds_minor: number;
    net_revenue_minor: number;
    dine_in_revenue_minor: number;
    takeaway_revenue_minor: number;
  };
  payment_breakdown: Record<string, number>;
  audit_red_flags_count: number;
  items_to_review: {
    served_orders_missing_invoice: number;
    idle_open_tables_over_90m: number;
    cash_drawer_variance_count: number;
  };
}

interface SalesReportPayload {
  top_items: Array<{
    menu_item_id: string;
    name: string;
    quantity: number;
    revenue_minor: number;
  }>;
}

interface AttendanceSummaryPayload {
  summary: {
    scheduled: number;
    present: number;
    late: number;
    absent: number;
    on_leave: number;
    missed_clock_out: number;
  };
}

interface FloorOverviewMini {
  floors: Array<{
    id: string;
    name: string;
    tables: Array<{
      id: string;
      active_sessions: Array<{ id: string }>;
    }>;
  }>;
  pending_approval_orders: Array<{ id: string }>;
  pending_counter_takeaways: Array<{ id: string }>;
  pending_service_requests: Array<{ id: string }>;
}

interface MenuGroupsMini {
  groups: Array<{
    id: string;
    name: string;
    categories: Array<{
      id: string;
      name: string;
      items: Array<{
        id: string;
        name: string;
        is_in_stock: boolean;
        stock_mode?: string;
        stock_count?: number | null;
      }>;
    }>;
  }>;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [restaurant, setRestaurant] = useState<RestaurantOverview | null>(null);
  const [closing, setClosing] = useState<DailyClosingPayload | null>(null);
  const [sales, setSales] = useState<SalesReportPayload | null>(null);
  const [attendance, setAttendance] = useState<AttendanceSummaryPayload | null>(
    null
  );
  const [floorMini, setFloorMini] = useState<FloorOverviewMini | null>(null);
  const [lowStockItems, setLowStockItems] = useState<
    Array<{ id: string; name: string; status: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [apiErrorMsg, setApiErrorMsg] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    const session = getAdminSession();
    if (!session) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const today = todayIsoDate();
    try {
      const [restRes, closeRes, salesRes, attRes, floorRes, menuRes] =
        await Promise.all([
          apiRequest<{ restaurant: RestaurantOverview }>(
            '/api/v1/admin/restaurant',
            { bearerToken: session.accessToken }
          ),
          apiRequest<DailyClosingPayload>(
            `/api/v1/reports/daily-closing?date=${today}`,
            { bearerToken: session.accessToken }
          ),
          apiRequest<SalesReportPayload>(
            `/api/v1/reports/sales?from=${today}&to=${today}`,
            { bearerToken: session.accessToken }
          ),
          apiRequest<AttendanceSummaryPayload>(
            `/api/v1/admin/attendance?date=${today}`,
            { bearerToken: session.accessToken }
          ),
          apiRequest<FloorOverviewMini>('/api/v1/staff/floor-overview', {
            bearerToken: session.accessToken,
          }),
          apiRequest<MenuGroupsMini>('/api/v1/admin/menu/groups', {
            bearerToken: session.accessToken,
          }),
        ]);

      setRestaurant(restRes.restaurant);
      setClosing(closeRes);
      setSales(salesRes);
      setAttendance(attRes);
      setFloorMini(floorRes);

      const alerts: Array<{ id: string; name: string; status: string }> = [];
      for (const grp of menuRes.groups || []) {
        for (const cat of grp.categories || []) {
          for (const item of cat.items || []) {
            if (!item.is_in_stock) {
              alerts.push({ id: item.id, name: item.name, status: 'Sold Out' });
            } else if (
              item.stock_mode === 'COUNTABLE' &&
              (item.stock_count ?? 0) <= 5
            ) {
              alerts.push({
                id: item.id,
                name: item.name,
                status: `${item.stock_count ?? 0} left`,
              });
            }
          }
        }
      }
      setLowStockItems(alerts);
      setApiErrorMsg(null);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        clearAdminSession();
        router.replace('/admin/login');
        return;
      }
      setApiErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'Backend API (http://localhost:4000) is unreachable — start apps/api to load real-time totals.'
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const currency =
    closing?.currency_code || restaurant?.currency_code || 'INR';
  const cashMinor = closing?.payment_breakdown?.CASH ?? 0;
  const digitalMinor =
    (closing?.payment_breakdown?.UPI_ONLINE ?? 0) +
    (closing?.payment_breakdown?.CARD_ONLINE ?? 0) +
    (closing?.payment_breakdown?.CARD_POS_MACHINE ?? 0) +
    (closing?.payment_breakdown?.UPI_COUNTER_QR ?? 0);

  const activeTablesCount =
    floorMini?.floors.reduce(
      (sum, floor) =>
        sum + floor.tables.filter((t) => t.active_sessions.length > 0).length,
      0
    ) ?? 0;

  const pendingApprovalsCount =
    (floorMini?.pending_approval_orders.length ?? 0) +
    (floorMini?.pending_counter_takeaways.length ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold text-slate-900">
            {restaurant?.name || 'Owner Live Dashboard'}
          </h1>
          <p className="text-sm text-slate-500">
            Live overview of today&apos;s sales, cash vs digital split, attendance,
            stock alerts, and audit checks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {restaurant ? (
            <Badge variant={restaurant.is_paused ? 'danger' : 'success'}>
              {restaurant.is_paused ? 'Orders Paused' : 'Accepting Orders'}
            </Badge>
          ) : (
            <Badge variant="warning">Preview / Offline</Badge>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadDashboard()}
            isLoading={loading}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      {apiErrorMsg && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {apiErrorMsg}
        </div>
      )}

      {/* Top KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>Today&apos;s Net Sales</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {formatMoney(closing?.totals.net_revenue_minor ?? 0, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {closing?.totals.invoice_count ?? 0} settled bill(s) · Refunds:{' '}
            {formatMoney(closing?.totals.refunds_minor ?? 0, currency)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>Cash vs Digital Split</span>
            <Banknote className="h-4 w-4 text-brand" />
          </div>
          <p className="mt-2 text-base font-bold text-slate-900">
            Cash: {formatMoney(cashMinor, currency)}
          </p>
          <p className="mt-0.5 text-base font-bold text-emerald-700">
            Digital: {formatMoney(digitalMinor, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Dine-In vs Takeaway tracked in{' '}
            <Link href="/admin/reports" className="underline">
              Daily Closing
            </Link>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>Live Floor &amp; Queue</span>
            <UtensilsCrossed className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {activeTablesCount} Active Table{activeTablesCount === 1 ? '' : 's'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {pendingApprovalsCount} pending approval(s) ·{' '}
            {floorMini?.pending_service_requests.length ?? 0} service call(s)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>Staff Attendance Today</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 flex flex-wrap gap-2 text-xs font-bold">
            <Badge variant="success">
              {attendance?.summary.present ?? 0} Present
            </Badge>
            <Badge variant="warning">
              {attendance?.summary.late ?? 0} Late
            </Badge>
            <Badge variant="danger">
              {attendance?.summary.absent ?? 0} Absent
            </Badge>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            <Link href="/admin/attendance" className="underline">
              Open Attendance Roster →
            </Link>
          </p>
        </div>
      </div>

      {/* Middle Insights Row */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Top 5 Items */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Top 5 Items Today
            </h2>
            <Link
              href="/admin/reports"
              className="text-xs font-semibold text-brand hover:underline"
            >
              Full Report
            </Link>
          </div>
          {!sales?.top_items.length ? (
            <p className="mt-4 text-sm text-slate-500">
              No dish sales recorded yet today.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {sales.top_items.map((item, idx) => (
                <li
                  key={item.menu_item_id}
                  className="flex items-center justify-between border-b border-slate-100 pb-2 text-sm last:border-b-0"
                >
                  <span className="truncate font-medium text-slate-800">
                    {idx + 1}. {item.name}
                  </span>
                  <span className="shrink-0 text-xs font-bold text-slate-600">
                    {item.quantity}x · {formatMoney(item.revenue_minor, currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Low / Zero Stock Alerts */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Low / Sold-Out Stock Alerts
            </h2>
            <Link
              href="/admin/menu"
              className="text-xs font-semibold text-brand hover:underline"
            >
              Manage Stock
            </Link>
          </div>
          {lowStockItems.length === 0 ? (
            <div className="mt-4 flex items-center gap-2 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>All tracked menu dishes are in stock.</span>
            </div>
          ) : (
            <ul className="mt-3 space-y-2">
              {lowStockItems.slice(0, 6).map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between rounded-lg bg-rose-50 px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-rose-900">
                    {item.name}
                  </span>
                  <Badge variant="danger">{item.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Audit Red Flags & Closing Checks */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Audit &amp; Closing Alerts
            </h2>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-3 space-y-2.5 text-sm">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-slate-700">Voids / Discounts / Refunds</span>
              <Badge
                variant={
                  (closing?.audit_red_flags_count ?? 0) > 0
                    ? 'danger'
                    : 'neutral'
                }
              >
                {closing?.audit_red_flags_count ?? 0} today
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-slate-700">Served Missing Invoice</span>
              <span className="font-bold text-slate-900">
                {closing?.items_to_review.served_orders_missing_invoice ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-slate-700">Idle Open Tables (&gt;90m)</span>
              <span className="font-bold text-slate-900">
                {closing?.items_to_review.idle_open_tables_over_90m ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-slate-700">Cash Drawer Variance Shifts</span>
              <span className="font-bold text-slate-900">
                {closing?.items_to_review.cash_drawer_variance_count ?? 0}
              </span>
            </div>
          </div>
          <Link
            href="/admin/audit"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            <AlertTriangle className="h-3.5 w-3.5" /> Inspect Audit Logs →
          </Link>
        </div>
      </div>

      {/* Quick Navigation Shortcuts */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            title: 'Reports & Daily Closing',
            desc: 'Daily Closing reconciliation, sales, GST tax & CSV exports.',
            href: '/admin/reports',
            icon: BarChart3,
          },
          {
            title: 'Order History',
            desc: 'Search orders by customer, phone, payment method & export CSV.',
            href: '/admin/history',
            icon: ReceiptText,
          },
          {
            title: 'Menu & Tables QR',
            desc: 'Categories, Veg / Non-Veg / Vegan dishes & QR standees.',
            href: '/admin/menu',
            icon: QrCode,
          },
          {
            title: 'Staff, PINs & Settings',
            desc: 'Manage waiters, cooks, shifts, taxes & counter tablet.',
            href: '/admin/settings',
            icon: Settings,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-brand/50"
            >
              <Icon className="h-5 w-5 text-brand" />
              <h3 className="mt-3 text-base font-semibold text-slate-900">
                {card.title}
              </h3>
              <p className="mt-1 text-xs text-slate-500">{card.desc}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
