'use client';

import React, { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { AuditReasonCode } from '@food-platform/shared';
import { Button, Modal } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';

const REASON_LABELS: Record<AuditReasonCode, string> = {
  SPILLED: 'Spilled / Dropped',
  QUALITY_ISSUE: 'Food Quality Issue',
  WRONG_ENTRY: 'Wrong Entry / Mistake',
  CUSTOMER_LEFT: 'Customer Left Unpaid',
  VIP_STAFF_DISCOUNT: 'VIP / Staff Discount',
  OUT_OF_STOCK: 'Item Out of Stock',
  OTHER: 'Other (Note Required)',
};

export interface ManagerOverrideModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  staffToken: string;
  allowedReasons?: AuditReasonCode[];
  onClose: () => void;
  onAuthorized: (payload: {
    overrideToken: string;
    reasonCode: AuditReasonCode;
    reasonNote: string;
  }) => Promise<void>;
}

/**
 * Enforces Manager 4-digit PIN + mandatory audit reason before sensitive POS mutations
 * (post-KOT voids, manual discounts, cooking cancellations, write-offs, refunds).
 */
export function ManagerOverrideModal({
  open,
  title,
  subtitle,
  staffToken,
  allowedReasons = [
    AuditReasonCode.SPILLED,
    AuditReasonCode.QUALITY_ISSUE,
    AuditReasonCode.WRONG_ENTRY,
    AuditReasonCode.VIP_STAFF_DISCOUNT,
    AuditReasonCode.OTHER,
  ],
  onClose,
  onAuthorized,
}: ManagerOverrideModalProps) {
  const firstAllowedReason = allowedReasons[0] ?? AuditReasonCode.OTHER;
  const [pin, setPin] = useState('');
  const [reasonCode, setReasonCode] = useState<AuditReasonCode>(firstAllowedReason);
  const [reasonNote, setReasonNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReasonCode(firstAllowedReason);
      setPin('');
      setReasonNote('');
      setError(null);
    }
  }, [open, firstAllowedReason]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!/^\d{4}$/.test(pin)) {
      setError('Enter a valid 4-digit Manager PIN.');
      return;
    }

    if (reasonCode === AuditReasonCode.OTHER && reasonNote.trim().length < 3) {
      setError('Please enter a short note (min 3 chars) when choosing Other.');
      return;
    }

    setBusy(true);
    try {
      const verifyRes = await apiRequest<{ override_token: string }>(
        '/api/v1/auth/manager/verify-pin',
        {
          method: 'POST',
          bearerToken: staffToken,
          body: { pin },
        }
      );

      await onAuthorized({
        overrideToken: verifyRes.override_token,
        reasonCode,
        reasonNote: reasonNote.trim(),
      });

      setPin('');
      setReasonNote('');
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Manager authorization failed.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            This action is permanently recorded in the Owner Audit Log with your
            name, reason, and rupee value.
          </span>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Audit Reason *
          </label>
          <select
            value={reasonCode}
            onChange={(e) => setReasonCode(e.target.value as AuditReasonCode)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {allowedReasons.map((code) => (
              <option key={code} value={code}>
                {REASON_LABELS[code] ?? code}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Note {reasonCode === AuditReasonCode.OTHER ? '*' : '(Optional)'}
          </label>
          <input
            type="text"
            maxLength={240}
            value={reasonNote}
            onChange={(e) => setReasonNote(e.target.value)}
            placeholder="Brief explanation for audit report..."
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Manager 4-Digit Override PIN *
          </label>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) =>
              setPin(e.target.value.replace(/\D/g, '').slice(0, 4))
            }
            placeholder="••••"
            className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center font-mono text-xl tracking-[0.4em]"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" isLoading={busy}>
            Authorize &amp; Apply
          </Button>
        </div>
      </form>
    </Modal>
  );
}
