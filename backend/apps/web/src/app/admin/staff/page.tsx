'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { Role } from '@food-platform/shared';
import { Badge, Button, Modal } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { getAdminSession } from '@/lib/admin-auth';

interface StaffMember {
  id: string;
  full_name: string;
  email: string | null;
  role: string;
  assigned_station_ids: string[] | null;
  assigned_floor_ids: string[] | null;
  is_active: boolean;
  created_at: string;
}

interface MenuGroupOption {
  id: string;
  name: string;
}

interface FloorOption {
  id: string;
  name: string;
}

const ROLE_LABELS: Record<string, string> = {
  OWNER: 'Owner',
  MANAGER: 'Manager',
  WAITER_CASHIER: 'Waiter / Cashier',
  KITCHEN: 'Kitchen Staff',
};

export default function AdminStaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [stations, setStations] = useState<MenuGroupOption[]>([]);
  const [floors, setFloors] = useState<FloorOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'MANAGER' | 'WAITER_CASHIER' | 'KITCHEN'>(
    Role.WAITER_CASHIER
  );
  const [pin, setPin] = useState('');
  const [selectedStations, setSelectedStations] = useState<string[]>([]);
  const [selectedFloors, setSelectedFloors] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [submitted, setSubmitted] = useState(false);

  const loadData = useCallback(async () => {
    const session = getAdminSession();
    if (!session) return;

    setLoading(true);
    setError(null);
    try {
      const [staffRes, groupsRes, floorsRes] = await Promise.all([
        apiRequest<{ staff: StaffMember[] }>('/api/v1/admin/staff', {
          bearerToken: session.accessToken,
        }),
        apiRequest<{ groups: MenuGroupOption[] }>('/api/v1/admin/menu/groups', {
          bearerToken: session.accessToken,
        }),
        apiRequest<{ floors: FloorOption[] }>('/api/v1/admin/floors', {
          bearerToken: session.accessToken,
        }),
      ]);
      setStaff(staffRes.staff ?? []);
      setStations(groupsRes.groups ?? []);
      setFloors(floorsRes.floors ?? []);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not load staff list.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingMember(null);
    setFullName('');
    setEmail('');
    setRole(Role.WAITER_CASHIER);
    setPin('');
    setSelectedStations([]);
    setSelectedFloors([]);
    setIsActive(true);
    setSubmitted(false);
    setModalOpen(true);
  };

  const openEditModal = (member: StaffMember) => {
    setEditingMember(member);
    setFullName(member.full_name);
    setEmail(member.email ?? '');
    setRole(
      member.role === Role.MANAGER ||
        member.role === Role.KITCHEN ||
        member.role === Role.WAITER_CASHIER
        ? member.role
        : Role.WAITER_CASHIER
    );
    setPin('');
    setSelectedStations(member.assigned_station_ids ?? []);
    setSelectedFloors(member.assigned_floor_ids ?? []);
    setIsActive(member.is_active);
    setSubmitted(false);
    setModalOpen(true);
  };

  const toggleInArray = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);

    const nameValid = fullName.trim().length >= 2;
    const pinValid = editingMember
      ? pin.length === 0 || /^\d{4}$/.test(pin)
      : /^\d{4}$/.test(pin);

    if (!nameValid || !pinValid) return;

    const session = getAdminSession();
    if (!session) return;

    setSaving(true);
    try {
      const payload = {
        full_name: fullName.trim(),
        email: email.trim() || null,
        role,
        ...(pin ? { pin } : {}),
        assigned_station_ids:
          role === Role.KITCHEN && selectedStations.length > 0
            ? selectedStations
            : null,
        assigned_floor_ids:
          role === Role.WAITER_CASHIER && selectedFloors.length > 0
            ? selectedFloors
            : null,
        ...(editingMember ? { is_active: isActive } : {}),
      };

      if (editingMember) {
        await apiRequest(`/api/v1/admin/staff/${editingMember.id}`, {
          method: 'PATCH',
          bearerToken: session.accessToken,
          body: payload,
        });
      } else {
        await apiRequest('/api/v1/admin/staff', {
          method: 'POST',
          bearerToken: session.accessToken,
          body: payload,
        });
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to save staff.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Staff &amp; Terminal PINs
          </h1>
          <p className="text-sm text-slate-500">
            Manage Waiters, Kitchen staff, and Managers. Non-manager staff do
            not require an email—just a 4-digit PIN.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          Add Staff
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-slate-500">
                    Loading staff...
                  </td>
                </tr>
              ) : staff.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-slate-500">
                    No staff members added yet.
                  </td>
                </tr>
              ) : (
                staff.map((member) => (
                  <tr key={member.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {member.full_name}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {ROLE_LABELS[member.role] ?? member.role}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {member.role === Role.KITCHEN
                        ? member.assigned_station_ids?.length
                          ? `${member.assigned_station_ids.length} station(s)`
                          : 'All Kitchen Stations'
                        : member.role === Role.WAITER_CASHIER
                          ? member.assigned_floor_ids?.length
                            ? `${member.assigned_floor_ids.length} floor(s)`
                            : 'All Tables'
                          : 'Full Store'}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {member.email || '— (PIN only)'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={member.is_active ? 'success' : 'neutral'}>
                        {member.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {member.role !== Role.OWNER && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditModal(member)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingMember ? 'Edit Staff Member' : 'Add Staff Member'}
        subtitle="Staff use their 4-digit PIN to switch operators or clock in on the Counter Tablet."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Full Name *
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Amit Kumar"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            {submitted && fullName.trim().length < 2 && (
              <p className="mt-1 text-xs text-rose-600">
                Full name must be at least 2 characters.
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Role *
              </label>
              <select
                value={role}
                onChange={(e) =>
                  setRole(
                    e.target.value as 'MANAGER' | 'WAITER_CASHIER' | 'KITCHEN'
                  )
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
              >
                <option value={Role.WAITER_CASHIER}>Waiter / Cashier</option>
                <option value={Role.KITCHEN}>Kitchen Staff</option>
                <option value={Role.MANAGER}>Manager</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                {editingMember
                  ? 'Reset 4-Digit PIN (Optional)'
                  : '4-Digit Terminal PIN *'}
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) =>
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder={editingMember ? 'Leave blank to keep' : '2222'}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm tracking-widest"
              />
              {submitted &&
                ((!editingMember && !/^\d{4}$/.test(pin)) ||
                  (editingMember && pin.length > 0 && !/^\d{4}$/.test(pin))) && (
                  <p className="mt-1 text-xs text-rose-600">
                    PIN must be exactly 4 digits.
                  </p>
                )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Email (Optional — needed only for remote Manager login)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="manager@restaurant.com"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          {role === Role.KITCHEN && stations.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Assigned Kitchen Stations (leave unchecked for All)
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {stations.map((st) => (
                  <label
                    key={st.id}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={selectedStations.includes(st.id)}
                      onChange={() =>
                        setSelectedStations((prev) => toggleInArray(prev, st.id))
                      }
                      className="rounded border-slate-300 text-brand"
                    />
                    {st.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          {role === Role.WAITER_CASHIER && floors.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Assigned Floor Zones (leave unchecked for All Tables)
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {floors.map((fl) => (
                  <label
                    key={fl.id}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={selectedFloors.includes(fl.id)}
                      onChange={() =>
                        setSelectedFloors((prev) => toggleInArray(prev, fl.id))
                      }
                      className="rounded border-slate-300 text-brand"
                    />
                    {fl.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          {editingMember && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand"
              />
              Account is active
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              {editingMember ? 'Save Changes' : 'Create Staff'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
