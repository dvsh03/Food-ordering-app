'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  Download,
  ExternalLink,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Badge, Button, Modal } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { getAdminSession } from '@/lib/admin-auth';

interface RestaurantTable {
  id: string;
  floor_zone_id: string;
  table_name: string;
  seat_capacity: number;
  qr_token: string;
  is_active: boolean;
}

interface FloorZone {
  id: string;
  name: string;
  sort_order: number;
  tables: RestaurantTable[];
}

export default function AdminTablesPage() {
  const [floors, setFloors] = useState<FloorZone[]>([]);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const [takeawayQr, setTakeawayQr] = useState<string>('');
  const [origin, setOrigin] = useState('http://localhost:3000');
  const [restaurantName, setRestaurantName] = useState('DineFlow Restaurant');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newFloorName, setNewFloorName] = useState('');
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [tableFloorId, setTableFloorId] = useState('');
  const [tableName, setTableName] = useState('');
  const [seatCapacity, setSeatCapacity] = useState('4');

  useEffect(() => {
    const base =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'http://localhost:3000';
    setOrigin(base);
    void QRCode.toDataURL(`${base}/takeaway`, { width: 280, margin: 2 }).then(
      setTakeawayQr
    );

    const session = getAdminSession();
    if (session?.restaurant?.name) {
      setRestaurantName(session.restaurant.name);
    }
  }, []);

  const generateQrs = useCallback(
    async (loadedFloors: FloorZone[], baseUrl: string) => {
      const map: Record<string, string> = {};
      for (const floor of loadedFloors) {
        for (const tbl of floor.tables) {
          const url = `${baseUrl}/t/${tbl.qr_token}`;
          map[tbl.id] = await QRCode.toDataURL(url, {
            width: 280,
            margin: 2,
          });
        }
      }
      setQrImages(map);
      const takeawayUrl = `${baseUrl}/takeaway`;
      setTakeawayQr(await QRCode.toDataURL(takeawayUrl, { width: 280, margin: 2 }));
    },
    []
  );

  const loadTables = useCallback(async () => {
    const session = getAdminSession();
    if (!session) return;

    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ floors: FloorZone[] }>(
        '/api/v1/admin/tables',
        { bearerToken: session.accessToken }
      );
      const loaded = res.floors ?? [];
      setFloors(loaded);
      if (loaded.length > 0 && !tableFloorId) {
        setTableFloorId(loaded[0].id);
      }
      const base =
        typeof window !== 'undefined'
          ? window.location.origin
          : 'http://localhost:3000';
      await generateQrs(loaded, base);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not load tables (is apps/api running?).'
      );
    } finally {
      setLoading(false);
    }
  }, [generateQrs, tableFloorId]);

  useEffect(() => {
    loadTables();
  }, [loadTables]);

  const createFloor = async (e: React.FormEvent) => {
    e.preventDefault();
    const session = getAdminSession();
    if (!session || !newFloorName.trim()) return;
    setSaving(true);
    try {
      await apiRequest('/api/v1/admin/floors', {
        method: 'POST',
        bearerToken: session.accessToken,
        body: { name: newFloorName.trim(), sort_order: floors.length + 1 },
      });
      setNewFloorName('');
      await loadTables();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to add floor.'
      );
    } finally {
      setSaving(false);
    }
  };

  const createTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const session = getAdminSession();
    if (!session || !tableFloorId || !tableName.trim()) return;
    setSaving(true);
    try {
      await apiRequest('/api/v1/admin/tables', {
        method: 'POST',
        bearerToken: session.accessToken,
        body: {
          floor_zone_id: tableFloorId,
          table_name: tableName.trim(),
          seat_capacity: Math.max(1, Number(seatCapacity) || 4),
          is_active: true,
        },
      });
      setTableName('');
      setTableModalOpen(false);
      await loadTables();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to create table.'
      );
    } finally {
      setSaving(false);
    }
  };

  const regenerateQr = async (tableId: string) => {
    const session = getAdminSession();
    if (!session) return;
    try {
      await apiRequest(`/api/v1/admin/tables/${tableId}/regenerate-qr`, {
        method: 'POST',
        bearerToken: session.accessToken,
      });
      await loadTables();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to regenerate QR token.'
      );
    }
  };

  const deleteTable = async (tableId: string) => {
    const session = getAdminSession();
    if (!session) return;
    try {
      await apiRequest(`/api/v1/admin/tables/${tableId}`, {
        method: 'DELETE',
        bearerToken: session.accessToken,
      });
      await loadTables();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to remove table.'
      );
    }
  };

  const downloadQrCard = async (label: string, subtitle: string, qrDataUrl: string) => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 440;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(restaurantName, 220, 56);

    ctx.fillStyle = '#ea580c';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(label, 220, 102);

    const img = new Image();
    img.src = qrDataUrl;
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
    });
    ctx.drawImage(img, 80, 130, 280, 280);

    ctx.fillStyle = '#475569';
    ctx.font = '16px sans-serif';
    ctx.fillText(subtitle, 220, 455);
    ctx.font = '13px sans-serif';
    ctx.fillText('Scan with your phone camera to order', 220, 485);

    const link = document.createElement('a');
    link.download = `${label.toLowerCase().replace(/\s+/g, '-')}-qr.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Tables &amp; Printable QR Codes
          </h1>
          <p className="text-sm text-slate-500">
            Each table gets an unguessable opaque QR token so outsiders cannot
            guess table URLs.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button
            variant="outline"
            onClick={() => window.print()}
            disabled={!takeawayQr && floors.every((f) => f.tables.length === 0)}
          >
            <Printer className="h-4 w-4" />
            Print / Save QR Sheet (PDF)
          </Button>
          <Button
            onClick={() => setTableModalOpen(true)}
            disabled={floors.length === 0}
          >
            <Plus className="h-4 w-4" />
            Add Table
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Add Floor + Takeaway Counter Poster */}
      <div className="grid gap-4 lg:grid-cols-2">
        <form
          onSubmit={createFloor}
          className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:hidden"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Add Floor / Zone
            </h2>
            <p className="text-xs text-slate-500">
              Group tables by area (e.g. Main Hall, Patio, Rooftop).
            </p>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newFloorName}
              onChange={(e) => setNewFloorName(e.target.value)}
              placeholder="e.g. Patio"
              required
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <Button type="submit" isLoading={saving}>
              Add Zone
            </Button>
          </div>
        </form>

        <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <Badge variant="info">Counter Poster</Badge>
            <h2 className="mt-2 text-base font-semibold text-slate-900">
              Takeaway Self-Pickup QR
            </h2>
            <p className="mt-1 text-xs text-slate-500">{origin}/takeaway</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="shrink-0 whitespace-nowrap"
                onClick={() =>
                  downloadQrCard(
                    'Takeaway Counter',
                    'Self-Pickup — Pay Upfront',
                    takeawayQr
                  )
                }
                disabled={!takeawayQr}
              >
                <Download className="h-3.5 w-3.5" />
                Download Poster
              </Button>
              <Link
                href="/takeaway"
                target="_blank"
                className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-brand hover:bg-brand-soft"
              >
                Preview <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
          {takeawayQr && (
            <img
              src={takeawayQr}
              alt="Takeaway QR"
              className="h-24 w-24 rounded-xl border border-slate-200 p-1"
            />
          )}
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading floors &amp; tables...
        </div>
      ) : floors.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          No floor zones created yet. Add one above first.
        </div>
      ) : (
        floors.map((floor) => (
          <div key={floor.id} className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">
              {floor.name}{' '}
              <span className="text-sm font-normal text-slate-500">
                ({floor.tables.length} tables)
              </span>
            </h2>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {floor.tables.map((tbl) => (
                <div
                  key={tbl.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {tbl.table_name}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {tbl.seat_capacity} seats · Token:{' '}
                        <span className="font-mono">{tbl.qr_token}</span>
                      </p>
                      <Link
                        href={`/t/${tbl.qr_token}`}
                        target="_blank"
                        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                      >
                        Open Customer View
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                    {qrImages[tbl.id] && (
                      <img
                        src={qrImages[tbl.id]}
                        alt={`QR for ${tbl.table_name}`}
                        className="h-20 w-20 rounded-lg border border-slate-200 p-1"
                      />
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        downloadQrCard(
                          tbl.table_name,
                          `${floor.name} · ${tbl.seat_capacity} Seats`,
                          qrImages[tbl.id] ?? ''
                        )
                      }
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download QR
                    </Button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => regenerateQr(tbl.id)}
                        title="Regenerate QR Token"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <RefreshCw className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTable(tbl.id)}
                        title="Remove Table"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}

      <Modal
        open={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        title="Add New Table"
      >
        <form onSubmit={createTable} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Floor Zone
            </label>
            <select
              value={tableFloorId}
              onChange={(e) => setTableFloorId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {floors.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Table Name *
            </label>
            <input
              type="text"
              value={tableName}
              onChange={(e) => setTableName(e.target.value)}
              placeholder="e.g. Table 6"
              required
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Seat Capacity
            </label>
            <input
              type="number"
              min="1"
              max="50"
              value={seatCapacity}
              onChange={(e) => setSeatCapacity(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setTableModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Create Table
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
