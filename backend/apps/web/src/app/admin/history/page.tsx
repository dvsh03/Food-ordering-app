'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Filter, RefreshCw, Search } from 'lucide-react';
import { formatMoney, OrderType, PaymentMethod } from '@food-platform/shared';
import { Badge, Button } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { getAdminSession } from '@/lib/admin-auth';
import {
  daysAgoIsoDate,
  downloadProtectedCsv,
  todayIsoDate,
} from '@/lib/admin-csv';

interface StaffOption {
  id: string;
  full_name: string;
}

interface OrderHistoryRow {
  id: string;
  order_number: string;
  order_type: string;
  pickup_token: string | null;
  status: string;
  customer_name: string | null;
  customer_phone: string | null;
  grand_total_minor: number;
  created_at: string;
  items: Array<{ item_name_snapshot: string; quantity: number }>;
  invoices: Array<{ id: string; invoice_number: string }>;
  table_session?: {
    id: string;
    invoices: Array<{ id: string; invoice_number: string }>;
    payments: Array<{ method: string; amount_minor: number }>;
  } | null;
  payments: Array<{ method: string; amount_minor: number }>;
}

export default function AdminOrderHistoryPage() {
  const [fromDate, setFromDate] = useState(() => daysAgoIsoDate(7));
  const [toDate, setToDate] = useState(() => todayIsoDate());
  const [searchQuery, setSearchQuery] = useState('');
  const [orderType, setOrderType] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [staffId, setStaffId] = useState('');

  const [filterOpen, setFilterOpen] = useState(false);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [orders, setOrders] = useState<OrderHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildQueryString = useCallback(
    (csv = false) => {
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      if (orderType) params.set('order_type', orderType);
      if (paymentMethod) params.set('payment_method', paymentMethod);
      if (staffId) params.set('staff_id', staffId);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (csv) params.set('format', 'csv');
      return params.toString();
    },
    [fromDate, toDate, orderType, paymentMethod, staffId, searchQuery]
  );

  const loadHistory = useCallback(async () => {
    const session = getAdminSession();
    if (!session) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [histRes, staffRes] = await Promise.all([
        apiRequest<{ orders: OrderHistoryRow[] }>(
          `/api/v1/reports/history?${buildQueryString(false)}`,
          { bearerToken: session.accessToken }
        ),
        apiRequest<{ staff: StaffOption[] }>('/api/v1/admin/staff', {
          bearerToken: session.accessToken,
        }),
      ]);
      setOrders(histRes.orders ?? []);
      setStaffOptions(staffRes.staff ?? []);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'API offline — connect backend to query order history.'
      );
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleExportCsv = async () => {
    const session = getAdminSession();
    if (!session || orders.length === 0) return;
    setExporting(true);
    try {
      await downloadProtectedCsv(
        `/api/v1/reports/history?${buildQueryString(true)}`,
        `order-history-${fromDate}-to-${toDate}.csv`,
        session.accessToken
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to export order history.'
      );
    } finally {
      setExporting(false);
    }
  };

  const activeFilterCount =
    (orderType ? 1 : 0) + (paymentMethod ? 1 : 0) + (staffId ? 1 : 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Order History</h1>
          <p className="text-sm text-slate-500">
            Search past Dine-In and Takeaway orders by phone, invoice #, payment
            method, or staff member.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            isLoading={loading}
            onClick={() => void loadHistory()}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button
            size="sm"
            disabled={orders.length === 0 || exporting}
            isLoading={exporting}
            onClick={() => void handleExportCsv()}
          >
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Filter Bar + Scrollable Filter Popover */}
      <div className="relative flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Order #, Phone, Customer, or Invoice #..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand"
          />
        </div>

        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />

        <div className="relative">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setFilterOpen((o) => !o)}
          >
            <Filter className="h-4 w-4" />
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </Button>

          {filterOpen && (
            <div className="absolute right-0 z-30 mt-2 max-h-[75vh] w-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Order Mode
                  </label>
                  <select
                    value={orderType}
                    onChange={(e) => setOrderType(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">All Modes</option>
                    <option value={OrderType.DINE_IN}>Dine-In</option>
                    <option value={OrderType.TAKEAWAY}>Takeaway</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">All Payment Methods</option>
                    {Object.values(PaymentMethod).map((pm) => (
                      <option key={pm} value={pm}>
                        {pm.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Staff Member
                  </label>
                  <select
                    value={staffId}
                    onChange={(e) => setStaffId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Any Staff</option>
                    {staffOptions.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-between gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setOrderType('');
                      setPaymentMethod('');
                      setStaffId('');
                    }}
                  >
                    Reset
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setFilterOpen(false);
                      void loadHistory();
                    }}
                  >
                    Apply Filters
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Order # / Date</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Customer / Items</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Invoice / Payment</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!orders.length ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-sm text-slate-500"
                  >
                    {loading
                      ? 'Searching order history...'
                      : 'No orders match the current filters.'}
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const invNo =
                    order.invoices[0]?.invoice_number ||
                    order.table_session?.invoices[0]?.invoice_number ||
                    null;
                  const payMethods =
                    order.payments.length > 0
                      ? order.payments
                      : order.table_session?.payments || [];

                  return (
                    <tr key={order.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">
                          {order.order_number}
                          {order.pickup_token ? ` (#${order.pickup_token})` : ''}
                        </p>
                        <p className="text-xs text-slate-500">
                          {new Date(order.created_at).toLocaleString()}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            order.order_type === OrderType.DINE_IN
                              ? 'brand'
                              : 'info'
                          }
                        >
                          {order.order_type === OrderType.DINE_IN
                            ? 'Dine-In'
                            : 'Takeaway'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <p className="font-semibold">
                          {order.customer_name || 'Guest'}
                          {order.customer_phone
                            ? ` · ${order.customer_phone}`
                            : ''}
                        </p>
                        <p className="text-slate-500">
                          {order.items
                            .map((i) => `${i.quantity}x ${i.item_name_snapshot}`)
                            .join(', ')}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="neutral">
                          {order.status.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p className="font-semibold text-slate-900">
                          {invNo || 'Uninvoiced'}
                        </p>
                        <p>
                          {payMethods.map((p) => p.method).join(', ') || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {formatMoney(order.grand_total_minor, 'INR')}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
