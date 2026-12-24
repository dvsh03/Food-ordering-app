'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ownerLoginSchema } from '@food-platform/shared';
import { Button } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { setAdminSession } from '@/lib/admin-auth';

interface LoginResponse {
  access_token: string;
  restaurant_id: string;
  onboarding_completed: boolean;
  restaurant: {
    id: string;
    name: string;
    slug?: string;
    currency_code?: string;
    timezone?: string;
  };
  staff: {
    id: string;
    full_name: string;
    email: string | null;
    role: string;
  };
}

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState<{ email?: boolean; password?: boolean }>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const parsed = ownerLoginSchema.safeParse({ email, password });
  const fieldErrors: Record<string, string> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? '');
      if (!fieldErrors[key]) {
        fieldErrors[key] =
          key === 'password' && !password
            ? 'Password is required.'
            : issue.message;
      }
    }
  }

  const showEmailError = (touched.email || submitted) && fieldErrors.email;
  const showPasswordError =
    (touched.password || submitted) && fieldErrors.password;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setServerError(null);

    if (!parsed.success) return;

    setLoading(true);
    try {
      const data = await apiRequest<LoginResponse>('/api/v1/auth/owner/login', {
        method: 'POST',
        body: parsed.data,
      });

      setAdminSession({
        accessToken: data.access_token,
        restaurantId: data.restaurant_id,
        onboardingCompleted: data.onboarding_completed,
        restaurant: data.restaurant,
        staff: data.staff,
      });

      router.push(data.onboarding_completed ? '/admin' : '/admin/onboarding');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to reach server. Is apps/api running?');
      }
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
            Owner &amp; Manager Login
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Sign in to manage your menu, tables, staff PINs, and reports.
          </p>
        </div>

        {serverError && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-slate-700"
            >
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
              placeholder="owner@spicegarden.demo"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
            {showEmailError && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-slate-700"
              >
                Password
              </label>
              <Link
                href="/admin/forgot-password"
                className="text-xs font-semibold text-brand hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
              placeholder="Enter your password"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
            {showPasswordError && (
              <p className="mt-1 text-xs text-rose-600">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <Button type="submit" fullWidth size="lg" isLoading={loading}>
            Sign In
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Setting up a new restaurant?{' '}
          <Link
            href="/admin/register"
            className="font-semibold text-brand hover:underline"
          >
            Create Owner Account
          </Link>
        </p>
      </div>
    </div>
  );
}
