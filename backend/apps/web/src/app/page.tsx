'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChefHat, QrCode, ShoppingBag, ShieldCheck, Store } from 'lucide-react';
import { formatMoney } from '@food-platform/shared';
import { Badge, Button, DietaryIndicator, Modal } from '@/components/ui';

export default function HomePage() {
  const router = useRouter();
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [tableCodeInput, setTableCodeInput] = useState('');

  const handleOpenTable = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tableCodeInput.trim();
    if (!cleaned) return;
    router.push(`/t/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-orange-50 via-white to-slate-50">
      <div className="mx-auto max-w-2xl px-4 py-10 sm:py-16">
        <div className="text-center">
          <Badge variant="brand">In-Restaurant Self Ordering</Badge>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Welcome to DineFlow
          </h1>
          <p className="mt-2 text-base text-slate-600">
            Scan your table QR sticker to order at your seat, or start a
            counter takeaway order.
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <QrCode className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-slate-900">
                I&apos;m at a Table
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Order rounds directly to your table and pay at the end of your
                meal.
              </p>
            </div>
            <Button
              className="mt-5"
              fullWidth
              onClick={() => setTableModalOpen(true)}
            >
              Enter Table QR Code
            </Button>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <ShoppingBag className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-slate-900">
                Takeaway / Self-Pickup
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Skip the line, pay upfront, and collect your bag using your
                pickup token.
              </p>
            </div>
            <Link href="/takeaway" className="mt-5 block">
              <Button variant="secondary" fullWidth>
                Order Takeaway
              </Button>
            </Link>
          </div>
        </div>

        {/* UI Kit Smoke Preview & Team Shortcuts */}
        <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <span className="text-sm font-semibold text-slate-800">
              Restaurant Operations Surfaces
            </span>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <DietaryIndicator dietaryType="VEG" showLabel />
              <DietaryIndicator dietaryType="NON_VEG" showLabel />
              <span>Sample Price: {formatMoney(26000, 'INR')}</span>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Link
              href="/staff"
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 px-3.5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Store className="h-4 w-4 text-brand" />
              Staff Counter
            </Link>
            <Link
              href="/kds"
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 px-3.5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ChefHat className="h-4 w-4 text-emerald-600" />
              Kitchen KDS
            </Link>
            <Link
              href="/admin"
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 px-3.5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ShieldCheck className="h-4 w-4 text-sky-600" />
              Owner Admin
            </Link>
          </div>
        </div>
      </div>

      <Modal
        open={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        title="Open Your Table"
        subtitle="Enter the table token from your QR sticker (e.g. demo seeded token: t1m9x4p2k8a1)."
      >
        <form onSubmit={handleOpenTable} className="space-y-4">
          <div>
            <label
              htmlFor="table-token"
              className="block text-sm font-medium text-slate-700"
            >
              Table QR Token
            </label>
            <input
              id="table-token"
              type="text"
              value={tableCodeInput}
              onChange={(e) => setTableCodeInput(e.target.value)}
              placeholder="e.g. t1m9x4p2k8a1"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTableModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!tableCodeInput.trim()}>
              Go to Table Menu
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
