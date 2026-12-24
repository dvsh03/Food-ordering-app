'use client';

import React from 'react';
import { formatMoney } from '@food-platform/shared';

export interface PrintableReceiptData {
  restaurantName: string;
  gstNumber?: string | null;
  fssaiNumber?: string | null;
  invoiceNumber: string;
  issuedAt: string;
  tableLabel: string;
  currencyCode?: string;
  items: Array<{
    name: string;
    quantity: number;
    lineTotalMinor: number;
  }>;
  subtotalMinor: number;
  discountMinor: number;
  taxBreakdown: Array<{ name: string; amount_minor?: number; amountMinor?: number }>;
  grandTotalMinor: number;
  payments?: Array<{ method: string; amount_minor: number }>;
}

/**
 * Clean 80mm thermal receipt block styled by globals.css @media print rules.
 */
export function ThermalReceiptPrint({
  receipt,
}: {
  receipt: PrintableReceiptData | null;
}) {
  if (!receipt) return null;
  const currency = receipt.currencyCode || 'INR';

  return (
    <div className="print-only-receipt mx-auto rounded-xl border border-dashed border-slate-300 bg-white p-4 text-xs text-slate-900">
      <div className="border-b border-dashed border-slate-300 pb-2 text-center">
        <p className="text-sm font-bold uppercase">{receipt.restaurantName}</p>
        {receipt.gstNumber && <p>GSTIN: {receipt.gstNumber}</p>}
        {receipt.fssaiNumber && <p>FSSAI: {receipt.fssaiNumber}</p>}
        <p className="mt-1 font-semibold">TAX INVOICE</p>
      </div>

      <div className="space-y-0.5 border-b border-dashed border-slate-300 py-2">
        <div className="flex justify-between">
          <span>Invoice:</span>
          <span className="font-bold">{receipt.invoiceNumber}</span>
        </div>
        <div className="flex justify-between">
          <span>Table:</span>
          <span>{receipt.tableLabel}</span>
        </div>
        <div className="flex justify-between">
          <span>Date:</span>
          <span>{new Date(receipt.issuedAt).toLocaleString()}</span>
        </div>
      </div>

      <table className="w-full border-b border-dashed border-slate-300 py-2">
        <thead>
          <tr className="border-b border-slate-200 text-left">
            <th className="py-1">Item</th>
            <th className="py-1 text-center">Qty</th>
            <th className="py-1 text-right">Amt</th>
          </tr>
        </thead>
        <tbody>
          {receipt.items.map((item, idx) => (
            <tr key={idx}>
              <td className="py-0.5 pr-1">{item.name}</td>
              <td className="py-0.5 text-center">{item.quantity}</td>
              <td className="py-0.5 text-right">
                {formatMoney(item.lineTotalMinor, currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="space-y-1 border-b border-dashed border-slate-300 py-2">
        <div className="flex justify-between">
          <span>Subtotal (excl. tax)</span>
          <span>{formatMoney(receipt.subtotalMinor, currency)}</span>
        </div>
        {receipt.discountMinor > 0 && (
          <div className="flex justify-between text-emerald-700">
            <span>Discount</span>
            <span>-{formatMoney(receipt.discountMinor, currency)}</span>
          </div>
        )}
        {receipt.taxBreakdown.map((tax, idx) => (
          <div key={idx} className="flex justify-between">
            <span>{tax.name}</span>
            <span>{formatMoney(tax.amount_minor ?? tax.amountMinor ?? 0, currency)}</span>
          </div>
        ))}
        <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-bold">
          <span>GRAND TOTAL</span>
          <span>{formatMoney(receipt.grandTotalMinor, currency)}</span>
        </div>
      </div>

      {receipt.payments && receipt.payments.length > 0 && (
        <div className="space-y-0.5 border-b border-dashed border-slate-300 py-2">
          <p className="font-semibold">Payments Received:</p>
          {receipt.payments.map((p, idx) => (
            <div key={idx} className="flex justify-between">
              <span>{p.method.replace(/_/g, ' ')}</span>
              <span>{formatMoney(p.amount_minor, currency)}</span>
            </div>
          ))}
        </div>
      )}

      <p className="pt-2 text-center text-[11px]">
        Thank you for dining with us!
      </p>
    </div>
  );
}
