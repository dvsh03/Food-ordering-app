'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { resetPasswordSchema } from '@food-platform/shared';
import { Button } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlToken = searchParams.get('token') ?? '';

  const [token, setToken] = useState(urlToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (urlToken) {
      setToken(urlToken);
    }
  }, [urlToken]);

  const parsed = resetPasswordSchema.safeParse({
    token,
    new_password: newPassword,
  });

  const fieldErrors: Record<string, string> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? '');
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
  }
  const mismatchError =
    submitted && newPassword !== confirmPassword
      ? 'Passwords do not match.'
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setServerError(null);

    if (!parsed.success || newPassword !== confirmPassword) {
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        '/api/v1/auth/owner/reset-password',
        {
          method: 'POST',
          body: parsed.data,
        }
      );
      setSuccessMsg(res.message);
    } catch (err) {
      setServerError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not reset password. Please request a new reset link.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-sm font-bold text-white">
            DF
          </span>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            Set New Password
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Choose a new password (minimum 8 characters) for your Owner or
            Manager account.
          </p>
        </div>

        {serverError && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {serverError}
          </div>
        )}

        {successMsg ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-800">
              {successMsg}
            </div>
            <Button
              fullWidth
              size="lg"
              onClick={() => router.push('/admin/login')}
            >
              Sign In with New Password
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {!urlToken && (
              <div>
                <label
                  htmlFor="reset-token"
                  className="block text-sm font-medium text-slate-700"
                >
                  Reset Token
                </label>
                <input
                  id="reset-token"
                  type="text"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste the reset token"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-xs outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                />
                {submitted && fieldErrors.token && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.token}
                  </p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="new-password"
                className="block text-sm font-medium text-slate-700"
              >
                New Password
              </label>
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
              />
              {submitted && fieldErrors.new_password && (
                <p className="mt-1 text-xs text-rose-600">
                  {fieldErrors.new_password}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="block text-sm font-medium text-slate-700"
              >
                Confirm New Password
              </label>
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
              />
              {mismatchError && (
                <p className="mt-1 text-xs text-rose-600">{mismatchError}</p>
              )}
            </div>

            <Button type="submit" fullWidth size="lg" isLoading={loading}>
              Update Password
            </Button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-slate-600">
          Need another reset link?{' '}
          <Link
            href="/admin/forgot-password"
            className="font-semibold text-brand hover:underline"
          >
            Request Again
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading...
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
