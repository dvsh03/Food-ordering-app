'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  ChefHat,
  Clock,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ReceiptText,
  Settings,
  ShieldAlert,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { clearAdminSession } from '@/lib/admin-auth';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/admin', icon: LayoutDashboard },
  { label: 'Menu Builder', href: '/admin/menu', icon: UtensilsCrossed },
  { label: 'Tables & QR', href: '/admin/tables', icon: QrCode },
  { label: 'Staff & PINs', href: '/admin/staff', icon: Users },
  { label: 'Attendance', href: '/admin/attendance', icon: Clock },
  { label: 'Reports', href: '/admin/reports', icon: BarChart3 },
  { label: 'Order History', href: '/admin/history', icon: ReceiptText },
  { label: 'Audit Logs', href: '/admin/audit', icon: ShieldAlert },
  { label: 'Settings', href: '/admin/settings', icon: Settings },
];

const QUICK_LAUNCH_ITEMS: NavItem[] = [
  { label: 'Staff Tablet POS', href: '/staff', icon: ReceiptText },
  { label: 'Kitchen Display (KDS)', href: '/kds', icon: ChefHat },
];

/**
 * Scroll-safe Admin shell layout.
 * Uses min-h-0 + overflow-y-auto on nav so bottom items never clip at 1280x720.
 */
export function AdminSidebar({
  restaurantName,
  staffName,
  children,
}: {
  restaurantName?: string;
  staffName?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSignOut = () => {
    clearAdminSession();
    window.location.assign('/admin/login');
  };

  const navContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-4">
        <Link href="/admin" className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white">
            DF
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-white">
              {restaurantName || 'DineFlow Admin'}
            </p>
            <p className="truncate text-xs text-slate-400">
              {staffName || 'Owner Portal'}
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {ADMIN_NAV_ITEMS.map((item) => {
          const isActive =
            item.href === '/admin'
              ? pathname === '/admin'
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={[
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-brand text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white',
              ].join(' ')}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <div className="pt-4">
          <p className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Operations
          </p>
          {QUICK_LAUNCH_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="shrink-0 border-t border-slate-800 p-3">
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <aside className="hidden w-64 shrink-0 lg:block">{navContent}</aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-950/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="h-full w-64 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {navContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="truncate text-sm font-semibold text-slate-900">
            {restaurantName || 'DineFlow Admin'}
          </span>
          <span className="w-9" />
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
