'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { forgotPasswordSchema } from '@food-platform/shared';
import { Button } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const parsed = forgotPasswordSchema.safeParse({ email });
  const emailError =
    submitted && !parsed.success ? parsed.error.issues[0]?.message : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setServerError(null);
    setServerMessage(null);

    if (!parsed.success) return;

    setLoading(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        '/api/v1/auth/owner/forgot-password',
        {
          method: 'POST',
          body: parsed.data,
        }
      );
      setServerMessage(res.message);
    } catch (err) {
      setServerError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to reach server. Make sure apps/api is running.'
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
            Forgot Password
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Enter your Owner or Manager email address to generate a 15-minute
            password reset link.
          </p>
        </div>

        {serverError && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {serverError}
          </div>
        )}

        {serverMessage && (
          <div className="mb-4 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800">
            <p>{serverMessage}</p>
            <p className="text-xs">
              Already have your reset token?{' '}
              <Link
                href="/admin/reset-password"
                className="font-semibold underline"
              >
                Enter Reset Token →
              </Link>
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="forgot-email"
              className="block text-sm font-medium text-slate-700"
            >
              Account Email
            </label>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@yourrestaurant.com"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
            {emailError && (
              <p className="mt-1 text-xs text-rose-600">{emailError}</p>
            )}
          </div>

          <Button type="submit" fullWidth size="lg" isLoading={loading}>
            Send Reset Link
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Remembered your password?{' '}
          <Link
            href="/admin/login"
            className="font-semibold text-brand hover:underline"
          >
            Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
