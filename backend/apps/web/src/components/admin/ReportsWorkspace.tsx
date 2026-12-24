'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Info, RefreshCw } from 'lucide-react';
import { formatMoney } from '@food-platform/shared';
import { Badge, Button } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { getAdminSession } from '@/lib/admin-auth';
import {
  daysAgoIsoDate,
  downloadProtectedCsv,
  todayIsoDate,
} from '@/lib/admin-csv';

export type ReportTab = 'DAILY_CLOSING' | 'SALES' | 'AUDIT_VOIDS' | 'TAX_INVOICES';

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
  cash_drawer_shifts: Array<{
    id: string;
    opening_float_minor: number;
    expected_cash_minor: number | null;
    actual_counted_cash_minor: number | null;
    variance_minor: number | null;
    status: string;
  }>;
  audit_red_flags_count: number;
  items_to_review: {
    served_orders_missing_invoice: number;
    idle_open_tables_over_90m: number;
    cash_drawer_variance_count: number;
  };
}

interface SalesPayload {
  from: string;
  to: string;
  currency_code: string;
  invoice_count: number;
  total_revenue_minor: number;
  average_bill_minor: number;
  top_items: Array<{
    menu_item_id: string;
    name: string;
    quantity: number;
    revenue_minor: number;
  }>;
}

interface MenuPerfPayload {
  currency_code: string;
  items: Array<{
    menu_item_id: string;
    name: string;
    category_name: string;
    dietary_type: string;
    quantity_sold: number;
    gross_revenue_minor: number;
    revenue_share_percent: number;
  }>;
}

interface AuditVoidsPayload {
  logs: Array<{
    id: string;
    created_at: string;
    action_type: string;
    entity_type: string;
    reason_code: string;
    reason_note: string | null;
    monetary_impact_minor: number;
    actor_type: string;
    actor_staff?: { id: string; full_name: string } | null;
    approver_manager?: { id: string; full_name: string } | null;
  }>;
}

interface TaxInvoicesPayload {
  invoices: Array<{
    id: string;
    invoice_number: string;
    issued_at: string;
    subtotal_minor: number;
    discount_minor: number;
    grand_total_minor: number;
    payments: Array<{ method: string; amount_minor: number }>;
  }>;
  credit_notes: Array<{
    id: string;
    credit_note_number: string;
    refund_amount_minor: number;
    refund_method: string;
    reason_note: string | null;
    created_at: string;
    original_invoice: { invoice_number: string };
  }>;
}

function MetricTooltip({ text }: { text: string }) {
  return (
    <span
      title={text}
      aria-label={text}
      className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-600"
    >
      <Info className="h-3.5 w-3.5" />
    </span>
  );
}

export function ReportsWorkspace({
  initialTab = 'DAILY_CLOSING',
}: {
  initialTab?: ReportTab;
}) {
  const [activeTab, setActiveTab] = useState<ReportTab>(initialTab);
  const [fromDate, setFromDate] = useState(() => daysAgoIsoDate(0));
  const [toDate, setToDate] = useState(() => todayIsoDate());

  const [dailyClosing, setDailyClosing] = useState<DailyClosingPayload | null>(
    null
  );
  const [sales, setSales] = useState<SalesPayload | null>(null);
  const [menuPerf, setMenuPerf] = useState<MenuPerfPayload | null>(null);
  const [auditVoids, setAuditVoids] = useState<AuditVoidsPayload | null>(null);
  const [taxInvoices, setTaxInvoices] = useState<TaxInvoicesPayload | null>(
    null
  );

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTab = useCallback(async () => {
    const session = getAdminSession();
    if (!session) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      if (activeTab === 'DAILY_CLOSING') {
        const res = await apiRequest<DailyClosingPayload>(
          `/api/v1/reports/daily-closing?date=${toDate}`,
          { bearerToken: session.accessToken }
        );
        setDailyClosing(res);
      } else if (activeTab === 'SALES') {
        const [salesRes, menuRes] = await Promise.all([
          apiRequest<SalesPayload>(
            `/api/v1/reports/sales?from=${fromDate}&to=${toDate}`,
            { bearerToken: session.accessToken }
          ),
          apiRequest<MenuPerfPayload>(
            `/api/v1/reports/menu?from=${fromDate}&to=${toDate}`,
            { bearerToken: session.accessToken }
          ),
        ]);
        setSales(salesRes);
        setMenuPerf(menuRes);
      } else if (activeTab === 'AUDIT_VOIDS') {
        const res = await apiRequest<AuditVoidsPayload>(
          `/api/v1/reports/audit-voids?from=${fromDate}&to=${toDate}`,
          { bearerToken: session.accessToken }
        );
        setAuditVoids(res);
      } else if (activeTab === 'TAX_INVOICES') {
        const res = await apiRequest<TaxInvoicesPayload>(
          `/api/v1/reports/tax-invoices?from=${fromDate}&to=${toDate}`,
          { bearerToken: session.accessToken }
        );
        setTaxInvoices(res);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'API offline — connect backend to load report metrics.'
      );
    } finally {
      setLoading(false);
    }
  }, [activeTab, fromDate, toDate]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  const handleExportCsv = async (
    kind: 'menu' | 'audit-voids' | 'tax-invoices'
  ) => {
    const session = getAdminSession();
    if (!session) return;
    setExporting(true);
    try {
      await downloadProtectedCsv(
        `/api/v1/reports/${kind}?from=${fromDate}&to=${toDate}&format=csv`,
        `${kind}-${fromDate}-to-${toDate}.csv`,
        session.accessToken
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not export CSV report.'
      );
    } finally {
      setExporting(false);
    }
  };

  const currency =
    dailyClosing?.currency_code ||
    sales?.currency_code ||
    menuPerf?.currency_code ||
    'INR';

  const rowCountForCurrentCsv =
    activeTab === 'SALES'
      ? menuPerf?.items.length ?? 0
      : activeTab === 'AUDIT_VOIDS'
        ? auditVoids?.logs.length ?? 0
        : activeTab === 'TAX_INVOICES'
          ? taxInvoices?.invoices.length ?? 0
          : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Financial Reports &amp; Audits
          </h1>
          <p className="text-sm text-slate-500">
            Daily Closing cash vs digital breakdown, item velocity, void audit
            trail, and GST tax ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab !== 'DAILY_CLOSING' && (
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm"
            />
          )}
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm"
          />
          <Button
            variant="outline"
            size="sm"
            isLoading={loading}
            onClick={() => void loadTab()}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          {activeTab !== 'DAILY_CLOSING' && (
            <Button
              size="sm"
              disabled={exporting || rowCountForCurrentCsv === 0}
              isLoading={exporting}
              onClick={() =>
                void handleExportCsv(
                  activeTab === 'SALES'
                    ? 'menu'
                    : activeTab === 'AUDIT_VOIDS'
                      ? 'audit-voids'
                      : 'tax-invoices'
                )
              }
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          )}
        </div>
      </div>

      {/* Scrollable Tabs on Mobile (390px safe) */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { id: 'DAILY_CLOSING' as const, label: 'Daily Closing' },
          { id: 'SALES' as const, label: 'Sales & Item Velocity' },
          { id: 'AUDIT_VOIDS' as const, label: 'Audit & Voids' },
          { id: 'TAX_INVOICES' as const, label: 'Tax & Invoices' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={[
              'shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors',
              activeTab === tab.id
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
            ].join(' ')}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {error}
        </div>
      )}

      {activeTab === 'DAILY_CLOSING' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <span>Net Revenue</span>
                <MetricTooltip text="Settled Invoice Grand Totals minus Credit Note Refunds issued on this date." />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">
                {formatMoney(
                  dailyClosing?.totals.net_revenue_minor ?? 0,
                  currency
                )}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {dailyClosing?.totals.invoice_count ?? 0} settled invoices
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <span>Dine-In vs Takeaway</span>
                <MetricTooltip text="Split between Table Sessions and Self-Pickup orders invoiced on this date." />
              </div>
              <p className="mt-2 text-sm font-bold text-slate-900">
                Dine-In:{' '}
                {formatMoney(
                  dailyClosing?.totals.dine_in_revenue_minor ?? 0,
                  currency
                )}
              </p>
              <p className="mt-0.5 text-sm font-bold text-sky-700">
                Takeaway:{' '}
                {formatMoney(
                  dailyClosing?.totals.takeaway_revenue_minor ?? 0,
                  currency
                )}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <span>Discounts &amp; Refunds</span>
                <MetricTooltip text="Manager-authorized bill discounts plus post-settlement cash or digital refunds." />
              </div>
              <p className="mt-2 text-sm font-bold text-amber-700">
                Discounts:{' '}
                {formatMoney(
                  dailyClosing?.totals.discount_total_minor ?? 0,
                  currency
                )}
              </p>
              <p className="mt-0.5 text-sm font-bold text-rose-700">
                Refunds:{' '}
                {formatMoney(dailyClosing?.totals.refunds_minor ?? 0, currency)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <span>Exceptions to Review</span>
                <MetricTooltip text="Flags served orders missing an invoice, idle tables > 90m, or non-zero drawer variance." />
              </div>
              <p className="mt-2 text-sm text-slate-700">
                Missing Invoices:{' '}
                <strong>
                  {dailyClosing?.items_to_review.served_orders_missing_invoice ??
                    0}
                </strong>
              </p>
              <p className="mt-0.5 text-sm text-slate-700">
                Drawer Variance Shifts:{' '}
                <strong>
                  {dailyClosing?.items_to_review.cash_drawer_variance_count ??
                    0}
                </strong>
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              Payment Method Breakdown
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {Object.entries(
                dailyClosing?.payment_breakdown || {
                  CASH: 0,
                  UPI_ONLINE: 0,
                  CARD_ONLINE: 0,
                  CARD_POS_MACHINE: 0,
                  UPI_COUNTER_QR: 0,
                }
              ).map(([method, amountMinor]) => (
                <div
                  key={method}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                >
                  <p className="text-xs font-semibold text-slate-500">
                    {method.replace(/_/g, ' ')}
                  </p>
                  <p className="mt-1 text-base font-extrabold text-slate-900">
                    {formatMoney(amountMinor, currency)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'SALES' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">
                Total Revenue
              </p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {formatMoney(sales?.total_revenue_minor ?? 0, currency)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">
                Invoices Settled
              </p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {sales?.invoice_count ?? 0}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">
                Average Bill Value
              </p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {formatMoney(sales?.average_bill_minor ?? 0, currency)}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Dish Name</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Dietary</th>
                    <th className="px-4 py-3 text-right">Qty Sold</th>
                    <th className="px-4 py-3 text-right">Revenue</th>
                    <th className="px-4 py-3 text-right">Share %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!menuPerf?.items.length ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-sm text-slate-500"
                      >
                        No item sales found for the selected range.
                      </td>
                    </tr>
                  ) : (
                    menuPerf.items.map((item) => (
                      <tr key={item.menu_item_id}>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {item.name}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {item.category_name}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="neutral">
                            {item.dietary_type === 'NON_VEG'
                              ? 'Non-Veg'
                              : item.dietary_type}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold">
                          {item.quantity_sold}
                        </td>
                        <td className="px-4 py-3 text-right font-bold">
                          {formatMoney(item.gross_revenue_minor, currency)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600">
                          {item.revenue_share_percent}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'AUDIT_VOIDS' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Staff / Approver</th>
                  <th className="px-4 py-3 text-right">Monetary Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!auditVoids?.logs.length ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-sm text-slate-500"
                    >
                      No voids, discounts, write-offs, or audit logs in this
                      window.
                    </td>
                  </tr>
                ) : (
                  auditVoids.logs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="danger">
                          {log.action_type.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <span className="font-semibold">{log.reason_code}</span>
                        {log.reason_note ? ` — ${log.reason_note}` : ''}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {log.actor_staff?.full_name || log.actor_type}
                        {log.approver_manager
                          ? ` (Approved: ${log.approver_manager.full_name})`
                          : ''}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-rose-700">
                        {formatMoney(log.monetary_impact_minor, currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'TAX_INVOICES' && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Issued</th>
                    <th className="px-4 py-3 text-right">Subtotal</th>
                    <th className="px-4 py-3 text-right">Discount</th>
                    <th className="px-4 py-3 text-right">Grand Total</th>
                    <th className="px-4 py-3">Payments</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!taxInvoices?.invoices.length ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-sm text-slate-500"
                      >
                        No tax invoices issued in the selected date range.
                      </td>
                    </tr>
                  ) : (
                    taxInvoices.invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {inv.invoice_number}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {new Date(inv.issued_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {formatMoney(inv.subtotal_minor, currency)}
                        </td>
                        <td className="px-4 py-3 text-right text-amber-700">
                          {formatMoney(inv.discount_minor, currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold">
                          {formatMoney(inv.grand_total_minor, currency)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {inv.payments
                            .map(
                              (p) =>
                                `${p.method}: ${formatMoney(p.amount_minor, currency)}`
                            )
                            .join(', ') || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {taxInvoices?.credit_notes.length ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4">
              <h3 className="text-sm font-bold text-rose-900">
                Credit Notes / Refunds ({taxInvoices.credit_notes.length})
              </h3>
              <ul className="mt-2 space-y-1 text-xs text-rose-800">
                {taxInvoices.credit_notes.map((cn) => (
                  <li key={cn.id}>
                    <strong>{cn.credit_note_number}</strong> (for{' '}
                    {cn.original_invoice.invoice_number}) —{' '}
                    {formatMoney(cn.refund_amount_minor, currency)} via{' '}
                    {cn.refund_method}
                    {cn.reason_note ? ` (${cn.reason_note})` : ''}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
