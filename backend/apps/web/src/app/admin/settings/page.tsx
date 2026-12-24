'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { PauseCircle, PlayCircle, Plus, TabletSmartphone, Trash2 } from 'lucide-react';
import { formatMoney } from '@food-platform/shared';
import { OperatingHoursEditor } from '@/components/admin/OperatingHoursEditor';
import { Badge, Button, Modal } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import {
  clearRegisteredDevice,
  getAdminSession,
  getRegisteredDeviceMeta,
  setRegisteredDevice,
} from '@/lib/admin-auth';
import { createDefaultWeekHours, type OperatingHourDraft } from '@/lib/time';

interface TaxComponent {
  id: string;
  component_name: string;
  rate_bps: number;
}

interface TaxSlab {
  id: string;
  name: string;
  total_rate_bps: number;
  is_default: boolean;
  components: TaxComponent[];
}

interface RestaurantData {
  id: string;
  name: string;
  restaurant_type: string;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  brand_color_hex: string;
  currency_code: string;
  fy_start_day: number;
  fy_start_month: number;
  tax_inclusive_pricing: boolean;
  gst_number: string | null;
  fssai_number: string | null;
  is_paused: boolean;
  pause_message: string | null;
  auto_approve_followup_rounds: boolean;
  max_unpaid_tab_minor: number;
  operating_hours: OperatingHourDraft[];
  tax_slabs: TaxSlab[];
}

interface StoreDevice {
  id: string;
  device_name: string;
  device_type: string;
  is_active: boolean;
  last_seen_at: string;
}

type SettingsTab = 'profile' | 'hours' | 'taxes' | 'operations';

export default function AdminSettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Profile fields
  const [name, setName] = useState('');
  const [restaurantType, setRestaurantType] = useState('Casual Dining');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [brandColor, setBrandColor] = useState('#ea580c');
  const [currencyCode, setCurrencyCode] = useState('INR');
  const [fyStartDay, setFyStartDay] = useState(1);

  // Hours
  const [hours, setHours] = useState<OperatingHourDraft[]>(
    createDefaultWeekHours()
  );

  // Taxes
  const [taxInclusive, setTaxInclusive] = useState(false);
  const [gstNumber, setGstNumber] = useState('');
  const [fssaiNumber, setFssaiNumber] = useState('');
  const [taxSlabs, setTaxSlabs] = useState<TaxSlab[]>([]);
  const [taxModalOpen, setTaxModalOpen] = useState(false);
  const [slabName, setSlabName] = useState('');
  const [slabComponents, setSlabComponents] = useState([
    { component_name: 'CGST', percent: '2.5' },
    { component_name: 'SGST', percent: '2.5' },
  ]);
  const [slabDefault, setSlabDefault] = useState(false);

  // Operations & Devices
  const [isPaused, setIsPaused] = useState(false);
  const [pauseMessage, setPauseMessage] = useState('');
  const [autoApproveFollowups, setAutoApproveFollowups] = useState(true);
  const [maxUnpaidRupees, setMaxUnpaidRupees] = useState('5000');
  const [devices, setDevices] = useState<StoreDevice[]>([]);
  const [localDeviceMeta, setLocalDeviceMeta] = useState<{
    id: string;
    device_name: string;
    device_type: string;
  } | null>(null);
  const [newDeviceName, setNewDeviceName] = useState('Front Counter Tablet');
  const [newDeviceType, setNewDeviceType] = useState<
    'COUNTER_TABLET' | 'KDS_SCREEN'
  >('COUNTER_TABLET');

  const loadSettings = useCallback(async () => {
    const session = getAdminSession();
    if (!session) return;

    setLoading(true);
    setError(null);
    try {
      const [restRes, devRes] = await Promise.all([
        apiRequest<{ restaurant: RestaurantData }>('/api/v1/admin/restaurant', {
          bearerToken: session.accessToken,
        }),
        apiRequest<{ devices: StoreDevice[] }>('/api/v1/auth/devices', {
          bearerToken: session.accessToken,
        }),
      ]);

      const r = restRes.restaurant;
      setName(r.name);
      setRestaurantType(r.restaurant_type);
      setPhone(r.phone ?? '');
      setAddress(r.address ?? '');
      setCity(r.city ?? '');
      setStateName(r.state ?? '');
      setPostalCode(r.postal_code ?? '');
      setBrandColor(r.brand_color_hex);
      setCurrencyCode(r.currency_code);
      setFyStartDay(r.fy_start_day);
      setTaxInclusive(r.tax_inclusive_pricing);
      setGstNumber(r.gst_number ?? '');
      setFssaiNumber(r.fssai_number ?? '');
      setIsPaused(r.is_paused);
      setPauseMessage(r.pause_message ?? '');
      setAutoApproveFollowups(r.auto_approve_followup_rounds);
      setMaxUnpaidRupees(String(Math.round(r.max_unpaid_tab_minor / 100)));
      setTaxSlabs(r.tax_slabs ?? []);
      setHours(
        r.operating_hours?.length > 0
          ? r.operating_hours
          : createDefaultWeekHours()
      );
      setDevices(devRes.devices ?? []);
      setLocalDeviceMeta(getRegisteredDeviceMeta());
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not load restaurant settings from server.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const showSuccess = (text: string) => {
    setMessage(text);
    setTimeout(() => setMessage(null), 4000);
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const session = getAdminSession();
    if (!session) return;

    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/v1/admin/restaurant', {
        method: 'PATCH',
        bearerToken: session.accessToken,
        body: {
          name: name.trim(),
          restaurant_type: restaurantType,
          phone: phone.trim() || undefined,
          address: address.trim() || undefined,
          city: city.trim() || undefined,
          state: stateName.trim() || undefined,
          postal_code: postalCode.trim() || undefined,
          brand_color_hex: brandColor,
          fy_start_day: fyStartDay,
        },
      });
      showSuccess('Restaurant profile updated.');
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to update profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  const saveHours = async () => {
    const session = getAdminSession();
    if (!session) return;

    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/v1/admin/hours', {
        method: 'PUT',
        bearerToken: session.accessToken,
        body: { slots: hours },
      });
      showSuccess('Operating hours saved.');
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to save hours.'
      );
    } finally {
      setSaving(false);
    }
  };

  const saveTaxPreferences = async () => {
    const session = getAdminSession();
    if (!session) return;

    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/v1/admin/restaurant', {
        method: 'PATCH',
        bearerToken: session.accessToken,
        body: {
          tax_inclusive_pricing: taxInclusive,
          gst_number: gstNumber.trim() || null,
          fssai_number: fssaiNumber.trim() || null,
        },
      });
      showSuccess('Tax settings saved.');
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to save tax info.'
      );
    } finally {
      setSaving(false);
    }
  };

  const createTaxSlab = async (e: React.FormEvent) => {
    e.preventDefault();
    const session = getAdminSession();
    if (!session) return;

    const components = slabComponents.map((c) => ({
      component_name: c.component_name.trim(),
      rate_bps: Math.round((Number(c.percent) || 0) * 100),
    }));
    const totalRateBps = components.reduce((sum, c) => sum + c.rate_bps, 0);

    setSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{ tax_slab: TaxSlab }>(
        '/api/v1/admin/tax-slabs',
        {
          method: 'POST',
          bearerToken: session.accessToken,
          body: {
            name: slabName.trim(),
            total_rate_bps: totalRateBps,
            is_default: slabDefault,
            components,
          },
        }
      );
      setTaxSlabs((prev) => [...prev, res.tax_slab]);
      setTaxModalOpen(false);
      setSlabName('');
      showSuccess('Tax slab created.');
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to create tax slab.'
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteSlab = async (id: string) => {
    const session = getAdminSession();
    if (!session) return;
    try {
      await apiRequest(`/api/v1/admin/tax-slabs/${id}`, {
        method: 'DELETE',
        bearerToken: session.accessToken,
      });
      setTaxSlabs((prev) => prev.filter((s) => s.id !== id));
      showSuccess('Tax slab removed.');
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Could not delete slab.'
      );
    }
  };

  const saveOperations = async () => {
    const session = getAdminSession();
    if (!session) return;

    setSaving(true);
    setError(null);
    try {
      const maxMinor = Math.max(0, Math.round((Number(maxUnpaidRupees) || 0) * 100));
      await apiRequest('/api/v1/admin/restaurant', {
        method: 'PATCH',
        bearerToken: session.accessToken,
        body: {
          is_paused: isPaused,
          pause_message: pauseMessage.trim() || null,
          auto_approve_followup_rounds: autoApproveFollowups,
          max_unpaid_tab_minor: maxMinor,
        },
      });
      showSuccess(
        isPaused
          ? 'Emergency Pause ENABLED — new customer orders are paused.'
          : 'Operational settings saved.'
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to save operations settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  const registerThisDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    const session = getAdminSession();
    if (!session) return;

    setSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{
        device: StoreDevice;
        device_token: string;
      }>('/api/v1/auth/device/register', {
        method: 'POST',
        bearerToken: session.accessToken,
        body: {
          device_name: newDeviceName.trim(),
          device_type: newDeviceType,
        },
      });

      setRegisteredDevice(res.device_token, {
        id: res.device.id,
        device_name: res.device.device_name,
        device_type: res.device.device_type,
      });
      setLocalDeviceMeta(res.device);
      setDevices((prev) => [res.device, ...prev]);
      showSuccess(
        `Registered "${res.device.device_name}" in this browser for PIN & Attendance.`
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to register device.'
      );
    } finally {
      setSaving(false);
    }
  };

  const revokeDevice = async (deviceId: string) => {
    const session = getAdminSession();
    if (!session) return;
    try {
      await apiRequest(`/api/v1/auth/devices/${deviceId}`, {
        method: 'DELETE',
        bearerToken: session.accessToken,
      });
      if (localDeviceMeta?.id === deviceId) {
        clearRegisteredDevice();
        setLocalDeviceMeta(null);
      }
      setDevices((prev) =>
        prev.map((d) => (d.id === deviceId ? { ...d, is_active: false } : d))
      );
      showSuccess('Device access revoked.');
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to revoke device.'
      );
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
        Loading restaurant settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Restaurant Settings
        </h1>
        <p className="text-sm text-slate-500">
          Configure store profile, operating hours, tax slabs, emergency pause,
          and registered counter tablets.
        </p>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            { id: 'profile', label: 'Profile & Brand' },
            { id: 'hours', label: 'Operating Hours' },
            { id: 'taxes', label: 'Tax Slabs & GST' },
            { id: 'operations', label: 'Pause & Devices' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={[
              'rounded-xl px-4 py-2 text-sm font-medium transition-colors',
              activeTab === tab.id
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50',
            ].join(' ')}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'profile' && (
        <form
          onSubmit={saveProfile}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Restaurant Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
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
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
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
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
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
                Brand Accent Color
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="color"
                  value={brandColor}
                  onChange={(e) => setBrandColor(e.target.value)}
                  className="h-9 w-12 rounded border border-slate-300"
                />
                <span className="font-mono text-xs text-slate-600">
                  {brandColor}
                </span>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" isLoading={saving}>
              Save Profile
            </Button>
          </div>
        </form>
      )}

      {activeTab === 'hours' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <OperatingHoursEditor slots={hours} onChange={setHours} />
          <div className="flex justify-end">
            <Button onClick={saveHours} isLoading={saving}>
              Update Operating Hours
            </Button>
          </div>
        </div>
      )}

      {activeTab === 'taxes' && (
        <div className="space-y-6">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                checked={taxInclusive}
                onChange={(e) => setTaxInclusive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand"
              />
              Menu prices already include tax (Tax-Inclusive Pricing)
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  GSTIN
                </label>
                <input
                  type="text"
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  FSSAI / License Number
                </label>
                <input
                  type="text"
                  value={fssaiNumber}
                  onChange={(e) => setFssaiNumber(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button onClick={saveTaxPreferences} isLoading={saving}>
                Save Tax Details
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Tax Slabs
                </h2>
                <p className="text-xs text-slate-500">
                  Assign different tax slabs per menu category (e.g., 5% Food vs
                  18% Beverages).
                </p>
              </div>
              <Button size="sm" onClick={() => setTaxModalOpen(true)}>
                <Plus className="h-4 w-4" />
                Add Tax Slab
              </Button>
            </div>

            <div className="space-y-3">
              {taxSlabs.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No active tax slabs configured yet.
                </p>
              ) : (
                taxSlabs.map((slab) => (
                  <div
                    key={slab.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {slab.name}
                        </span>
                        <Badge variant="info">
                          {(slab.total_rate_bps / 100).toFixed(2)}%
                        </Badge>
                        {slab.is_default && (
                          <Badge variant="success">Default</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {slab.components
                          .map(
                            (c) =>
                              `${c.component_name}: ${(c.rate_bps / 100).toFixed(2)}%`
                          )
                          .join(' + ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteSlab(slab.id)}
                      className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="Delete tax slab"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'operations' && (
        <div className="space-y-6">
          {/* Emergency Pause & Controls */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Emergency Pause &amp; Ordering Rules
                </h2>
                <p className="text-xs text-slate-500">
                  Pause new QR/Takeaway orders immediately during kitchen overload.
                </p>
              </div>
              <Button
                variant={isPaused ? 'primary' : 'danger'}
                onClick={() => setIsPaused((p) => !p)}
              >
                {isPaused ? (
                  <>
                    <PlayCircle className="h-4 w-4" />
                    Resume Orders
                  </>
                ) : (
                  <>
                    <PauseCircle className="h-4 w-4" />
                    Pause All New Orders
                  </>
                )}
              </Button>
            </div>

            {isPaused && (
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Message Shown to Customers
                </label>
                <input
                  type="text"
                  value={pauseMessage}
                  onChange={(e) => setPauseMessage(e.target.value)}
                  placeholder="Kitchen experiencing heavy rush — ordering resumes shortly."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            )}

            <label className="flex items-center gap-2.5 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={autoApproveFollowups}
                onChange={(e) => setAutoApproveFollowups(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand"
              />
              Auto-approve follow-up rounds on already-open tables
            </label>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Max Unpaid Table Tab Limit ({currencyCode})
              </label>
              <input
                type="number"
                min={0}
                value={maxUnpaidRupees}
                onChange={(e) => setMaxUnpaidRupees(e.target.value)}
                className="mt-1.5 w-48 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <p className="mt-1 text-xs text-slate-500">
                Currently set to{' '}
                {formatMoney(
                  Math.round((Number(maxUnpaidRupees) || 0) * 100),
                  currencyCode
                )}
                .
              </p>
            </div>

            <div className="flex justify-end">
              <Button onClick={saveOperations} isLoading={saving}>
                Save Operations Settings
              </Button>
            </div>
          </div>

          {/* Registered Devices */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <TabletSmartphone className="h-5 w-5 text-brand" />
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Registered Store Tablets (Counter &amp; KDS)
                </h2>
                <p className="text-xs text-slate-500">
                  Only registered Counter Tablets can unlock Staff PIN switching
                  and Attendance Clock-In.
                </p>
              </div>
            </div>

            {localDeviceMeta && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                This browser is currently registered as:{' '}
                <strong>{localDeviceMeta.device_name}</strong> (
                {localDeviceMeta.device_type}).
              </div>
            )}

            <form
              onSubmit={registerThisDevice}
              className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="min-w-[200px] flex-1">
                <label className="block text-xs font-medium text-slate-700">
                  Device Name
                </label>
                <input
                  type="text"
                  value={newDeviceName}
                  onChange={(e) => setNewDeviceName(e.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Device Type
                </label>
                <select
                  value={newDeviceType}
                  onChange={(e) =>
                    setNewDeviceType(
                      e.target.value as 'COUNTER_TABLET' | 'KDS_SCREEN'
                    )
                  }
                  className="mt-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="COUNTER_TABLET">Counter Tablet</option>
                  <option value="KDS_SCREEN">KDS Kitchen Screen</option>
                </select>
              </div>
              <Button type="submit" isLoading={saving}>
                Register This Browser
              </Button>
            </form>

            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
              {devices.length === 0 ? (
                <p className="p-4 text-sm text-slate-500">
                  No tablets registered yet.
                </p>
              ) : (
                devices.map((dev) => (
                  <div
                    key={dev.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {dev.device_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {dev.device_type}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={dev.is_active ? 'success' : 'neutral'}>
                        {dev.is_active ? 'Active' : 'Revoked'}
                      </Badge>
                      {dev.is_active && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => revokeDevice(dev.id)}
                        >
                          Revoke
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Tax Slab Modal */}
      <Modal
        open={taxModalOpen}
        onClose={() => setTaxModalOpen(false)}
        title="Add Tax Slab"
        subtitle="Define total percentage split into components (e.g. CGST 2.5% + SGST 2.5%)."
      >
        <form onSubmit={createTaxSlab} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Slab Name *
            </label>
            <input
              type="text"
              value={slabName}
              onChange={(e) => setSlabName(e.target.value)}
              placeholder="e.g. Beverages 18%"
              required
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">
              Tax Components
            </label>
            {slabComponents.map((comp, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={comp.component_name}
                  onChange={(e) =>
                    setSlabComponents((prev) =>
                      prev.map((c, i) =>
                        i === idx ? { ...c, component_name: e.target.value } : c
                      )
                    )
                  }
                  placeholder="CGST"
                  required
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={comp.percent}
                  onChange={(e) =>
                    setSlabComponents((prev) =>
                      prev.map((c, i) =>
                        i === idx ? { ...c, percent: e.target.value } : c
                      )
                    )
                  }
                  className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <span className="text-xs text-slate-500">%</span>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setSlabComponents((prev) => [
                  ...prev,
                  { component_name: '', percent: '0' },
                ])
              }
              className="text-xs font-medium text-brand hover:underline"
            >
              + Add component
            </button>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={slabDefault}
              onChange={(e) => setSlabDefault(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand"
            />
            Set as default restaurant tax slab
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setTaxModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving} disabled={!slabName.trim()}>
              Create Tax Slab
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
