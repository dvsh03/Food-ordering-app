'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ownerRegisterSchema } from '@food-platform/shared';
import { Button } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { setAdminSession } from '@/lib/admin-auth';

interface RegisterResponse {
  access_token: string;
  restaurant_id: string;
  onboarding_completed: boolean;
  restaurant: {
    id: string;
    name: string;
    slug: string;
  };
  staff: {
    id: string;
    full_name: string;
    email: string | null;
    role: string;
  };
}

export default function AdminRegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('1111');
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const parsed = ownerRegisterSchema.safeParse({
    full_name: fullName,
    restaurant_name: restaurantName,
    email,
    password,
    pin,
  });

  const fieldErrors: Record<string, string> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? '');
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
  }

  const getErr = (key: string) =>
    (touched[key] || submitted) && fieldErrors[key] ? fieldErrors[key] : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setServerError(null);

    if (!parsed.success) return;

    setLoading(true);
    try {
      const data = await apiRequest<RegisterResponse>(
        '/api/v1/auth/owner/register',
        {
          method: 'POST',
          body: parsed.data,
        }
      );

      setAdminSession({
        accessToken: data.access_token,
        restaurantId: data.restaurant_id,
        onboardingCompleted: data.onboarding_completed,
        restaurant: data.restaurant,
        staff: data.staff,
      });

      router.push('/admin/onboarding');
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
            Create Your Restaurant Account
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Start with one restaurant—takes under 5 minutes to set up.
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
              htmlFor="reg-name"
              className="block text-sm font-medium text-slate-700"
            >
              Your Full Name
            </label>
            <input
              id="reg-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              onBlur={() => setTouched((p) => ({ ...p, full_name: true }))}
              placeholder="e.g. Sahil Sharma"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
            {getErr('full_name') && (
              <p className="mt-1 text-xs text-rose-600">
                {getErr('full_name')}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-restaurant"
              className="block text-sm font-medium text-slate-700"
            >
              Restaurant Name
            </label>
            <input
              id="reg-restaurant"
              type="text"
              value={restaurantName}
              onChange={(e) => setRestaurantName(e.target.value)}
              onBlur={() =>
                setTouched((p) => ({ ...p, restaurant_name: true }))
              }
              placeholder="e.g. Spice Garden Bistro"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
            {getErr('restaurant_name') && (
              <p className="mt-1 text-xs text-rose-600">
                {getErr('restaurant_name')}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-email"
              className="block text-sm font-medium text-slate-700"
            >
              Owner Email
            </label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setTouched((p) => ({ ...p, email: true }))}
              placeholder="you@restaurant.com"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
            {getErr('email') && (
              <p className="mt-1 text-xs text-rose-600">{getErr('email')}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-password"
                className="block text-sm font-medium text-slate-700"
              >
                Password (8+ chars)
              </label>
              <input
                id="reg-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => setTouched((p) => ({ ...p, password: true }))}
                placeholder="Min 8 characters"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
              />
              {getErr('password') && (
                <p className="mt-1 text-xs text-rose-600">
                  {getErr('password')}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-pin"
                className="block text-sm font-medium text-slate-700"
              >
                4-Digit Override PIN
              </label>
              <input
                id="reg-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) =>
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                onBlur={() => setTouched((p) => ({ ...p, pin: true }))}
                placeholder="1111"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm tracking-widest outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
              />
              {getErr('pin') && (
                <p className="mt-1 text-xs text-rose-600">{getErr('pin')}</p>
              )}
            </div>
          </div>

          <Button type="submit" fullWidth size="lg" isLoading={loading}>
            Create Account &amp; Continue
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link
            href="/admin/login"
            className="font-semibold text-brand hover:underline"
          >
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
