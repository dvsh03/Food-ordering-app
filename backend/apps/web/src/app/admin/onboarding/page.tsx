'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { OperatingHoursEditor } from '@/components/admin/OperatingHoursEditor';
import { Badge, Button } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import {
  getAdminSession,
  updateAdminSessionOnboarding,
} from '@/lib/admin-auth';
import { createDefaultWeekHours, type OperatingHourDraft } from '@/lib/time';

const RESTAURANT_TYPES = [
  'Fine Dining',
  'Casual Dining',
  'Fast Food / QSR',
  'Café',
  'Cloud Kitchen',
  'Bakery',
  'Bar / Lounge',
  'Food Truck',
];

const COUNTRIES = [
  { code: 'IN', label: 'India', currency: 'INR', timezone: 'Asia/Kolkata' },
  { code: 'US', label: 'United States', currency: 'USD', timezone: 'America/New_York' },
  { code: 'GB', label: 'United Kingdom', currency: 'GBP', timezone: 'Europe/London' },
  { code: 'AE', label: 'UAE', currency: 'AED', timezone: 'Asia/Dubai' },
];

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

interface DraftTable {
  table_name: string;
  seat_capacity: number;
}

interface DraftFloor {
  name: string;
  tables: DraftTable[];
}

export default function AdminOnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1 fields
  const [name, setName] = useState('');
  const [restaurantType, setRestaurantType] = useState('Casual Dining');
  const [countryCode, setCountryCode] = useState('IN');
  const [stateName, setStateName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [phone, setPhone] = useState('');
  const [brandColor, setBrandColor] = useState('#ea580c');
  const [currencyCode, setCurrencyCode] = useState('INR');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [fyStartDay, setFyStartDay] = useState(1);
  const [fyStartMonth, setFyStartMonth] = useState(4);
  const [taxInclusive, setTaxInclusive] = useState(false);
  const [gstNumber, setGstNumber] = useState('');
  const [fssaiNumber, setFssaiNumber] = useState('');
  const [step1Submitted, setStep1Submitted] = useState(false);

  // Step 2 hours
  const [hours, setHours] = useState<OperatingHourDraft[]>(
    createDefaultWeekHours()
  );

  // Step 3 floors & tables
  const [draftFloors, setDraftFloors] = useState<DraftFloor[]>([
    {
      name: 'Main Hall',
      tables: [
        { table_name: 'Table 1', seat_capacity: 4 },
        { table_name: 'Table 2', seat_capacity: 4 },
        { table_name: 'Table 3', seat_capacity: 4 },
      ],
    },
  ]);

  // Step 4 preferences
  const [autoApproveFollowups, setAutoApproveFollowups] = useState(true);

  useEffect(() => {
    const session = getAdminSession();
    if (!session) {
      router.replace('/admin/login');
      return;
    }
    if (session.restaurant?.name) {
      setName(session.restaurant.name);
    }
  }, [router]);

  const handleCountryChange = (nextCode: string) => {
    setCountryCode(nextCode);
    const found = COUNTRIES.find((c) => c.code === nextCode);
    if (found) {
      setCurrencyCode(found.currency);
      setTimezone(found.timezone);
    }
  };

  const saveStep1 = async () => {
    setStep1Submitted(true);
    setError(null);
    if (name.trim().length < 2) return;

    const session = getAdminSession();
    if (!session) return;

    setSaving(true);
    try {
      await apiRequest('/api/v1/admin/restaurant', {
        method: 'PATCH',
        bearerToken: session.accessToken,
        body: {
          name: name.trim(),
          restaurant_type: restaurantType,
          country_code: countryCode,
          ...(stateName.trim() ? { state: stateName.trim() } : {}),
          ...(city.trim() ? { city: city.trim() } : {}),
          ...(address.trim() ? { address: address.trim() } : {}),
          ...(postalCode.trim() ? { postal_code: postalCode.trim() } : {}),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          brand_color_hex: brandColor,
          currency_code: currencyCode,
          timezone,
          fy_start_day: fyStartDay,
          fy_start_month: fyStartMonth,
          tax_inclusive_pricing: taxInclusive,
          gst_number: gstNumber.trim() || null,
          fssai_number: fssaiNumber.trim() || null,
        },
      });
      setStep(2);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to save restaurant profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  const saveStep2 = async () => {
    setError(null);
    const session = getAdminSession();
    if (!session) return;

    setSaving(true);
    try {
      await apiRequest('/api/v1/admin/hours', {
        method: 'PUT',
        bearerToken: session.accessToken,
        body: { slots: hours },
      });
      setStep(3);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to save operating hours.'
      );
    } finally {
      setSaving(false);
    }
  };

  const saveStep3 = async (skip: boolean) => {
    setError(null);
    if (skip) {
      setStep(4);
      return;
    }

    const session = getAdminSession();
    if (!session) return;

    setSaving(true);
    try {
      for (let floorIdx = 0; floorIdx < draftFloors.length; floorIdx++) {
        const floor = draftFloors[floorIdx];
        const floorRes = await apiRequest<{ floor: { id: string } }>(
          '/api/v1/admin/floors',
          {
            method: 'POST',
            bearerToken: session.accessToken,
            body: {
              name: floor.name.trim() || `Section ${floorIdx + 1}`,
              sort_order: floorIdx + 1,
            },
          }
        );

        for (const tbl of floor.tables) {
          if (!tbl.table_name.trim()) continue;
          await apiRequest('/api/v1/admin/tables', {
            method: 'POST',
            bearerToken: session.accessToken,
            body: {
              floor_zone_id: floorRes.floor.id,
              table_name: tbl.table_name.trim(),
              seat_capacity: tbl.seat_capacity,
              is_active: true,
            },
          });
        }
      }
      setStep(4);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to create tables.'
      );
    } finally {
      setSaving(false);
    }
  };

  const finishOnboarding = async () => {
    setError(null);
    const session = getAdminSession();
    if (!session) return;

    setSaving(true);
    try {
      await apiRequest('/api/v1/admin/restaurant', {
        method: 'PATCH',
        bearerToken: session.accessToken,
        body: {
          auto_approve_followup_rounds: autoApproveFollowups,
          onboarding_completed: true,
        },
      });
      updateAdminSessionOnboarding(true);
      router.push('/admin');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to finish onboarding.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge variant="brand">Step {step} of 4</Badge>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              Restaurant Onboarding
            </h1>
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4].map((num) => (
              <span
                key={num}
                className={[
                  'h-2 w-10 rounded-full',
                  num <= step ? 'bg-brand' : 'bg-slate-200',
                ].join(' ')}
              />
            ))}
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {step === 1 && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-slate-900">
                1. Restaurant Info, Tax &amp; Financial Year
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Restaurant Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Spice Garden Bistro"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-brand"
                  />
                  {step1Submitted && name.trim().length < 2 && (
                    <p className="mt-1 text-xs text-rose-600">
                      Restaurant name must be at least 2 characters.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Restaurant Type
                  </label>
                  <select
                    value={restaurantType}
                    onChange={(e) => setRestaurantType(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                  >
                    {RESTAURANT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Country
                  </label>
                  <select
                    value={countryCode}
                    onChange={(e) => handleCountryChange(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label} ({c.currency})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    State
                  </label>
                  <input
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="Karnataka"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    City
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Bengaluru"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Street Address
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="12 MG Road, Indiranagar"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Postal Code
                  </label>
                  <input
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="560038"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Brand Color
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      type="color"
                      value={brandColor}
                      onChange={(e) => setBrandColor(e.target.value)}
                      className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300"
                    />
                    <span className="text-xs font-mono text-slate-600">
                      {brandColor}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Financial Year Start Day (1–31)
                  </label>
                  <select
                    value={fyStartDay}
                    onChange={(e) => setFyStartDay(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Financial Year Start Month
                  </label>
                  <select
                    value={fyStartMonth}
                    onChange={(e) => setFyStartMonth(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                  >
                    {MONTHS.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value)}
                    placeholder="29ABCDE1234F1Z5"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    FSSAI / Health Permit No. (Optional)
                  </label>
                  <input
                    type="text"
                    value={fssaiNumber}
                    onChange={(e) => setFssaiNumber(e.target.value)}
                    placeholder="11223344556677"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                <input
                  type="checkbox"
                  checked={taxInclusive}
                  onChange={(e) => setTaxInclusive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-brand"
                />
                <span>
                  <strong>Menu prices already include tax</strong> (Tax-inclusive
                  pricing)
                </span>
              </label>

              <div className="flex justify-end">
                <Button onClick={saveStep1} isLoading={saving}>
                  Save &amp; Continue
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-slate-900">
                2. Operating Hours
              </h2>
              <OperatingHoursEditor slots={hours} onChange={setHours} />
              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button onClick={saveStep2} isLoading={saving}>
                  Save Hours &amp; Continue
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-slate-900">
                  3. Floor &amp; Table Layout
                </h2>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setDraftFloors((prev) => {
                      const totalTables = prev.reduce(
                        (s, f) => s + f.tables.length,
                        0
                      );
                      return [
                        ...prev,
                        {
                          name: `Section ${prev.length + 1}`,
                          tables: [
                            {
                              table_name: `Table ${totalTables + 1}`,
                              seat_capacity: 4,
                            },
                          ],
                        },
                      ];
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Floor / Section
                </Button>
              </div>

              <div className="space-y-4">
                {draftFloors.map((floor, floorIdx) => (
                  <div
                    key={floorIdx}
                    className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div className="min-w-[200px] flex-1">
                        <label className="block text-sm font-medium text-slate-700">
                          Floor / Section Name
                        </label>
                        <input
                          type="text"
                          value={floor.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftFloors((prev) =>
                              prev.map((f, fi) =>
                                fi === floorIdx ? { ...f, name: val } : f
                              )
                            );
                          }}
                          placeholder="e.g. Main Hall, Patio, Rooftop"
                          className="mt-1.5 w-full max-w-sm rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                        />
                      </div>
                      {draftFloors.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setDraftFloors((prev) =>
                              prev.filter((_, fi) => fi !== floorIdx)
                            )
                          }
                        >
                          <Trash2 className="h-4 w-4 text-rose-500" />
                          Remove Section
                        </Button>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      {floor.tables.map((tbl, tblIdx) => (
                        <div key={tblIdx} className="flex items-center gap-3">
                          <input
                            type="text"
                            value={tbl.table_name}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftFloors((prev) =>
                                prev.map((f, fi) =>
                                  fi === floorIdx
                                    ? {
                                        ...f,
                                        tables: f.tables.map((t, ti) =>
                                          ti === tblIdx
                                            ? { ...t, table_name: val }
                                            : t
                                        ),
                                      }
                                    : f
                                )
                              );
                            }}
                            placeholder="Table Name"
                            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                          />
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={tbl.seat_capacity}
                            onChange={(e) => {
                              const cap = Math.max(
                                1,
                                Number(e.target.value) || 1
                              );
                              setDraftFloors((prev) =>
                                prev.map((f, fi) =>
                                  fi === floorIdx
                                    ? {
                                        ...f,
                                        tables: f.tables.map((t, ti) =>
                                          ti === tblIdx
                                            ? { ...t, seat_capacity: cap }
                                            : t
                                        ),
                                      }
                                    : f
                                )
                              );
                            }}
                            aria-label="Seat capacity"
                            className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                          />
                          <span className="text-xs text-slate-500">seats</span>
                          {floor.tables.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraftFloors((prev) =>
                                  prev.map((f, fi) =>
                                    fi === floorIdx
                                      ? {
                                          ...f,
                                          tables: f.tables.filter(
                                            (_, ti) => ti !== tblIdx
                                          ),
                                        }
                                      : f
                                  )
                                )
                              }
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setDraftFloors((prev) => {
                            const totalTables = prev.reduce(
                              (s, f) => s + f.tables.length,
                              0
                            );
                            return prev.map((f, fi) =>
                              fi === floorIdx
                                ? {
                                    ...f,
                                    tables: [
                                      ...f.tables,
                                      {
                                        table_name: `Table ${totalTables + 1}`,
                                        seat_capacity: 4,
                                      },
                                    ],
                                  }
                                : f
                            );
                          })
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Table
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap justify-between gap-2">
                <Button variant="outline" onClick={() => setStep(2)}>
                  Back
                </Button>
                <div className="flex gap-2">
                  <Button variant="ghost" onClick={() => saveStep3(true)}>
                    Set up tables later
                  </Button>
                  <Button onClick={() => saveStep3(false)} isLoading={saving}>
                    Create Tables &amp; Continue
                  </Button>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div className="flex items-center gap-2.5 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" />
                <h2 className="text-lg font-semibold text-slate-900">
                  4. Ordering Preferences &amp; Launch
                </h2>
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <input
                  type="checkbox"
                  checked={autoApproveFollowups}
                  onChange={(e) => setAutoApproveFollowups(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-brand"
                />
                <div className="text-sm">
                  <p className="font-semibold text-slate-900">
                    Auto-send follow-up rounds on already-open tables
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    Round 1 on an empty table always requires waiter confirmation
                    to block prank orders. Follow-up rounds (e.g., desserts or
                    extra naans) can fire straight to Kitchen automatically.
                  </p>
                </div>
              </label>

              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setStep(3)}>
                  Back
                </Button>
                <Button onClick={finishOnboarding} isLoading={saving}>
                  Save &amp; Go to Dashboard
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
