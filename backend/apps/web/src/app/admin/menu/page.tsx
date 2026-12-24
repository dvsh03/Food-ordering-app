'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Link2,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DietaryType,
  formatMoney,
  ModifierGroupType,
  StockMode,
} from '@food-platform/shared';
import { Badge, Button, DietaryIndicator, Modal } from '@/components/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { getAdminSession } from '@/lib/admin-auth';

interface MenuGroup {
  id: string;
  name: string;
  sort_order: number;
}

interface TaxSlabOption {
  id: string;
  name: string;
  total_rate_bps: number;
}

interface MenuCategory {
  id: string;
  group_id: string;
  tax_slab_id: string | null;
  name: string;
  sort_order: number;
  group?: { id: string; name: string };
  tax_slab?: TaxSlabOption | null;
}

interface ModifierOption {
  id: string;
  name: string;
  price_delta_minor: number;
  is_in_stock: boolean;
  sort_order: number;
}

interface ModifierGroup {
  id: string;
  name: string;
  group_type: 'VARIANT_SIZE' | 'ADD_ON';
  min_select: number;
  max_select: number;
  options: ModifierOption[];
}

interface MenuItem {
  id: string;
  category_id: string;
  item_code: string | null;
  name: string;
  description: string | null;
  image_url: string | null;
  base_price_minor: number;
  dietary_type: string;
  allergen_tags: string[];
  prep_time_minutes: number;
  is_bestseller: boolean;
  stock_mode: 'MANUAL_TOGGLE' | 'COUNTABLE';
  stock_count: number | null;
  is_in_stock: boolean;
  available_for_delivery: boolean;
  modifier_groups?: Array<{
    modifier_group_id: string;
    sort_order: number;
    modifier_group?: ModifierGroup;
  }>;
}

type BuilderTab = 'items' | 'modifiers' | 'structure';

export default function AdminMenuPage() {
  const [tab, setTab] = useState<BuilderTab>('items');
  const [groups, setGroups] = useState<MenuGroup[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [modifierGroups, setModifierGroups] = useState<ModifierGroup[]>([]);
  const [taxSlabs, setTaxSlabs] = useState<TaxSlabOption[]>([]);
  const [currencyCode, setCurrencyCode] = useState('INR');

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Dish Add/Edit Modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemCode, setItemCode] = useState('');
  const [itemCategoryId, setItemCategoryId] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemPriceMajor, setItemPriceMajor] = useState('');
  const [itemDietary, setItemDietary] = useState<string>(DietaryType.VEG);
  const [itemAllergens, setItemAllergens] = useState('');
  const [itemPrepMins, setItemPrepMins] = useState('15');
  const [itemBestseller, setItemBestseller] = useState(false);
  const [itemStockMode, setItemStockMode] = useState<'MANUAL_TOGGLE' | 'COUNTABLE'>(
    StockMode.MANUAL_TOGGLE
  );
  const [itemStockCount, setItemStockCount] = useState('20');
  const [itemDeliveryAvail, setItemDeliveryAvail] = useState(true);
  const [itemImageUrl, setItemImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  // Link Modifiers Modal
  const [linkModalItem, setLinkModalItem] = useState<MenuItem | null>(null);
  const [linkedGroupIds, setLinkedGroupIds] = useState<string[]>([]);

  // Modifier Group Modal (separate labels for VARIANT_SIZE vs ADD_ON)
  const [modModalOpen, setModModalOpen] = useState(false);
  const [modGroupType, setModGroupType] = useState<'VARIANT_SIZE' | 'ADD_ON'>(
    ModifierGroupType.VARIANT_SIZE
  );
  const [modGroupName, setModGroupName] = useState('');
  const [modMinSelect, setModMinSelect] = useState('1');
  const [modMaxSelect, setModMaxSelect] = useState('1');
  const [modOptions, setModOptions] = useState<
    Array<{ name: string; priceMajor: string }>
  >([{ name: '', priceMajor: '0' }]);

  // Structure (Group & Category) forms
  const [newGroupName, setNewGroupName] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [newCatGroupId, setNewCatGroupId] = useState('');
  const [newCatTaxId, setNewCatTaxId] = useState('');

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const loadAll = useCallback(async () => {
    const session = getAdminSession();
    if (!session) return;

    setLoading(true);
    setError(null);
    try {
      const [restRes, grpRes, catRes, itemRes, modRes, taxRes] =
        await Promise.all([
          apiRequest<{ restaurant: { currency_code: string } }>(
            '/api/v1/admin/restaurant',
            { bearerToken: session.accessToken }
          ),
          apiRequest<{ groups: MenuGroup[] }>('/api/v1/admin/menu/groups', {
            bearerToken: session.accessToken,
          }),
          apiRequest<{ categories: MenuCategory[] }>(
            '/api/v1/admin/menu/categories',
            { bearerToken: session.accessToken }
          ),
          apiRequest<{ items: MenuItem[] }>('/api/v1/admin/menu/items', {
            bearerToken: session.accessToken,
          }),
          apiRequest<{ modifier_groups: ModifierGroup[] }>(
            '/api/v1/admin/menu/modifier-groups',
            { bearerToken: session.accessToken }
          ),
          apiRequest<{ tax_slabs: TaxSlabOption[] }>('/api/v1/admin/tax-slabs', {
            bearerToken: session.accessToken,
          }),
        ]);

      setCurrencyCode(restRes.restaurant.currency_code || 'INR');
      setGroups(grpRes.groups ?? []);
      setCategories(catRes.categories ?? []);
      setItems(itemRes.items ?? []);
      setModifierGroups(modRes.modifier_groups ?? []);
      setTaxSlabs(taxRes.tax_slabs ?? []);

      if (grpRes.groups?.length && !newCatGroupId) {
        setNewCatGroupId(grpRes.groups[0].id);
      }
      if (catRes.categories?.length && !itemCategoryId) {
        setItemCategoryId(catRes.categories[0].id);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not load menu data (is apps/api running?).'
      );
    } finally {
      setLoading(false);
    }
  }, [itemCategoryId, newCatGroupId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (
        selectedCategoryId !== 'ALL' &&
        item.category_id !== selectedCategoryId
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.item_code ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, selectedCategoryId, searchQuery]);

  const openNewItemModal = () => {
    setEditingItem(null);
    setItemName('');
    setItemCode('');
    setItemCategoryId(categories[0]?.id ?? '');
    setItemDesc('');
    setItemPriceMajor('');
    setItemDietary(DietaryType.VEG);
    setItemAllergens('');
    setItemPrepMins('15');
    setItemBestseller(false);
    setItemStockMode(StockMode.MANUAL_TOGGLE);
    setItemStockCount('20');
    setItemDeliveryAvail(true);
    setItemImageUrl('');
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: MenuItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemCode(item.item_code ?? '');
    setItemCategoryId(item.category_id);
    setItemDesc(item.description ?? '');
    setItemPriceMajor((item.base_price_minor / 100).toFixed(2));
    setItemDietary(item.dietary_type);
    setItemAllergens(item.allergen_tags.join(', '));
    setItemPrepMins(String(item.prep_time_minutes));
    setItemBestseller(item.is_bestseller);
    setItemStockMode(item.stock_mode);
    setItemStockCount(String(item.stock_count ?? 0));
    setItemDeliveryAvail(item.available_for_delivery);
    setItemImageUrl(item.image_url ?? '');
    setItemModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Image must be under 2 MB.');
      return;
    }
    const session = getAdminSession();
    if (!session) return;

    setUploadingImage(true);
    setError(null);
    try {
      const sig = await apiRequest<{
        api_key: string;
        timestamp: number;
        folder: string;
        signature: string;
        upload_url: string;
      }>('/api/v1/admin/media/sign', {
        method: 'POST',
        bearerToken: session.accessToken,
        body: { folder: 'menu' },
      });

      const form = new FormData();
      form.append('file', file);
      form.append('api_key', sig.api_key);
      form.append('timestamp', String(sig.timestamp));
      form.append('folder', sig.folder);
      form.append('signature', sig.signature);

      const uploadResp = await fetch(sig.upload_url, {
        method: 'POST',
        body: form,
      });
      const uploadJson = (await uploadResp.json()) as { secure_url?: string };
      if (!uploadResp.ok || !uploadJson.secure_url) {
        throw new Error('Cloudinary upload failed.');
      }
      setItemImageUrl(uploadJson.secure_url);
      flashNotice('Dish photo uploaded.');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? `${err.message} You can still paste an image URL below.`
          : 'Upload failed — you can paste an external image URL instead.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const saveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    const session = getAdminSession();
    if (!session || !itemCategoryId) return;

    setSaving(true);
    setError(null);
    try {
      const payload = {
        category_id: itemCategoryId,
        item_code: itemCode.trim() || null,
        name: itemName.trim(),
        description: itemDesc.trim() || null,
        image_url: itemImageUrl.trim() || null,
        base_price_minor: Math.max(
          0,
          Math.round((Number(itemPriceMajor) || 0) * 100)
        ),
        dietary_type: itemDietary,
        allergen_tags: itemAllergens
          .split(',')
          .map((t) => t.trim().toUpperCase())
          .filter(Boolean),
        prep_time_minutes: Math.max(1, Number(itemPrepMins) || 15),
        is_bestseller: itemBestseller,
        stock_mode: itemStockMode,
        stock_count:
          itemStockMode === StockMode.COUNTABLE
            ? Math.max(0, Number(itemStockCount) || 0)
            : null,
        available_for_delivery: itemDeliveryAvail,
      };

      if (editingItem) {
        await apiRequest(`/api/v1/admin/menu/items/${editingItem.id}`, {
          method: 'PATCH',
          bearerToken: session.accessToken,
          body: payload,
        });
        flashNotice('Dish updated.');
      } else {
        await apiRequest('/api/v1/admin/menu/items', {
          method: 'POST',
          bearerToken: session.accessToken,
          body: payload,
        });
        flashNotice('Dish created.');
      }
      setItemModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to save dish.'
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleDishStock = async (item: MenuItem) => {
    const session = getAdminSession();
    if (!session) return;
    try {
      await apiRequest(`/api/v1/admin/menu/items/${item.id}`, {
        method: 'PATCH',
        bearerToken: session.accessToken,
        body: { is_in_stock: !item.is_in_stock },
      });
      setItems((prev) =>
        prev.map((x) =>
          x.id === item.id ? { ...x, is_in_stock: !x.is_in_stock } : x
        )
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to toggle stock.'
      );
    }
  };

  const deleteDish = async (itemId: string) => {
    const session = getAdminSession();
    if (!session) return;
    try {
      await apiRequest(`/api/v1/admin/menu/items/${itemId}`, {
        method: 'DELETE',
        bearerToken: session.accessToken,
      });
      setItems((prev) => prev.filter((x) => x.id !== itemId));
      flashNotice('Dish deleted.');
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to delete dish.'
      );
    }
  };

  const openLinkModifiers = (item: MenuItem) => {
    setLinkModalItem(item);
    const existingIds =
      item.modifier_groups?.map((g) => g.modifier_group_id) ?? [];
    setLinkedGroupIds(existingIds);
  };

  const saveLinkedModifiers = async () => {
    const session = getAdminSession();
    if (!session || !linkModalItem) return;
    setSaving(true);
    try {
      await apiRequest(
        `/api/v1/admin/menu/items/${linkModalItem.id}/modifiers`,
        {
          method: 'PUT',
          bearerToken: session.accessToken,
          body: {
            modifier_groups: linkedGroupIds.map((id, idx) => ({
              modifier_group_id: id,
              sort_order: idx + 1,
            })),
          },
        }
      );
      setLinkModalItem(null);
      flashNotice('Dish modifiers updated.');
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to link modifiers.'
      );
    } finally {
      setSaving(false);
    }
  };

  const openModifierModal = (type: 'VARIANT_SIZE' | 'ADD_ON') => {
    setModGroupType(type);
    setModGroupName('');
    setModMinSelect(type === 'VARIANT_SIZE' ? '1' : '0');
    setModMaxSelect(type === 'VARIANT_SIZE' ? '1' : '3');
    setModOptions([
      {
        name: type === 'VARIANT_SIZE' ? 'Regular' : '',
        priceMajor: '0',
      },
    ]);
    setModModalOpen(true);
  };

  const saveModifierGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const session = getAdminSession();
    if (!session) return;

    const validOptions = modOptions
      .filter((o) => o.name.trim())
      .map((o, idx) => ({
        name: o.name.trim(),
        price_delta_minor: Math.max(
          0,
          Math.round((Number(o.priceMajor) || 0) * 100)
        ),
        is_in_stock: true,
        sort_order: idx + 1,
      }));

    if (validOptions.length === 0) {
      setError('Add at least one option row.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/v1/admin/menu/modifier-groups', {
        method: 'POST',
        bearerToken: session.accessToken,
        body: {
          name: modGroupName.trim(),
          group_type: modGroupType,
          min_select: Math.max(0, Number(modMinSelect) || 0),
          max_select: Math.max(1, Number(modMaxSelect) || 1),
          options: validOptions,
        },
      });
      setModModalOpen(false);
      flashNotice('Modifier group created.');
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to create modifier group.'
      );
    } finally {
      setSaving(false);
    }
  };

  const createGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const session = getAdminSession();
    if (!session || !newGroupName.trim()) return;
    setSaving(true);
    try {
      await apiRequest('/api/v1/admin/menu/groups', {
        method: 'POST',
        bearerToken: session.accessToken,
        body: { name: newGroupName.trim(), sort_order: groups.length + 1 },
      });
      setNewGroupName('');
      flashNotice('Kitchen station created.');
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to create group.'
      );
    } finally {
      setSaving(false);
    }
  };

  const createCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const session = getAdminSession();
    if (!session || !newCatName.trim() || !newCatGroupId) return;
    setSaving(true);
    try {
      await apiRequest('/api/v1/admin/menu/categories', {
        method: 'POST',
        bearerToken: session.accessToken,
        body: {
          group_id: newCatGroupId,
          tax_slab_id: newCatTaxId || null,
          name: newCatName.trim(),
          sort_order: categories.length + 1,
        },
      });
      setNewCatName('');
      flashNotice('Category created.');
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to create category.'
      );
    } finally {
      setSaving(false);
    }
  };

  const moveCategory = async (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= categories.length) return;
    const session = getAdminSession();
    if (!session) return;

    const currentCat = categories[index];
    const swapCat = categories[targetIndex];
    const currentOrder = currentCat.sort_order ?? index + 1;
    const swapOrder = swapCat.sort_order ?? targetIndex + 1;

    setSaving(true);
    try {
      await Promise.all([
        apiRequest(`/api/v1/admin/menu/categories/${currentCat.id}`, {
          method: 'PATCH',
          bearerToken: session.accessToken,
          body: {
            sort_order: swapOrder === currentOrder ? targetIndex + 1 : swapOrder,
          },
        }),
        apiRequest(`/api/v1/admin/menu/categories/${swapCat.id}`, {
          method: 'PATCH',
          bearerToken: session.accessToken,
          body: {
            sort_order: swapOrder === currentOrder ? index + 1 : currentOrder,
          },
        }),
      ]);
      flashNotice('Category order updated.');
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not reorder category.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Menu Builder</h1>
          <p className="text-sm text-slate-500">
            Organize kitchen stations, categories, dishes, portion sizes, and
            add-on rules.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => openModifierModal(ModifierGroupType.VARIANT_SIZE)}
          >
            <Plus className="h-4 w-4" />
            New Portion Size Group
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => openModifierModal(ModifierGroupType.ADD_ON)}
          >
            <Plus className="h-4 w-4" />
            New Add-On Group
          </Button>
          <Button onClick={openNewItemModal} disabled={categories.length === 0}>
            <Plus className="h-4 w-4" />
            Add Dish
          </Button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            { id: 'items', label: `Dishes (${items.length})` },
            {
              id: 'modifiers',
              label: `Sizes & Add-Ons (${modifierGroups.length})`,
            },
            {
              id: 'structure',
              label: `Stations & Categories (${categories.length})`,
            },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={[
              'rounded-xl px-4 py-2 text-sm font-medium transition-colors',
              tab === t.id
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
            ].join(' ')}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'items' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dish name or item code (e.g. S01)..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-brand"
              />
            </div>

            <select
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ALL">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
              Loading menu items...
            </div>
          ) : categories.length === 0 ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
              Create at least one Kitchen Station and Category in the{' '}
              <button
                type="button"
                onClick={() => setTab('structure')}
                className="font-semibold underline"
              >
                Stations &amp; Categories
              </button>{' '}
              tab before adding dishes.
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No dishes match your filter. Click <strong>Add Dish</strong> to
              create one.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  className={[
                    'flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-sm',
                    item.is_in_stock
                      ? 'border-slate-200'
                      : 'border-rose-200 bg-rose-50/30',
                  ].join(' ')}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <DietaryIndicator dietaryType={item.dietary_type} />
                        {item.item_code && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-slate-600">
                            {item.item_code}
                          </span>
                        )}
                      </div>
                      <Badge variant={item.is_in_stock ? 'success' : 'danger'}>
                        {item.is_in_stock ? 'In Stock' : 'Sold Out'}
                      </Badge>
                    </div>

                    <h3 className="mt-2.5 text-base font-semibold text-slate-900">
                      {item.name}
                    </h3>
                    {item.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                        {item.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {formatMoney(item.base_price_minor, currencyCode)}
                      </span>
                      {item.is_bestseller && (
                        <Badge variant="brand">Bestseller</Badge>
                      )}
                      {item.stock_mode === StockMode.COUNTABLE && (
                        <Badge variant="info">
                          Qty: {item.stock_count ?? 0}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toggleDishStock(item)}
                    >
                      {item.is_in_stock ? 'Mark Sold Out' : 'Mark In Stock'}
                    </Button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openLinkModifiers(item)}
                        title="Link Sizes & Add-Ons"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Link2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditItemModal(item)}
                        title="Edit Dish"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteDish(item.id)}
                        title="Delete Dish"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'modifiers' && (
        <div className="grid gap-4 sm:grid-cols-2">
          {modifierGroups.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 sm:col-span-2">
              No portion sizes or add-on groups yet. Create one using the buttons
              above.
            </div>
          ) : (
            modifierGroups.map((mg) => (
              <div
                key={mg.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-brand" />
                    <h3 className="font-semibold text-slate-900">{mg.name}</h3>
                  </div>
                  <Badge
                    variant={
                      mg.group_type === ModifierGroupType.VARIANT_SIZE
                        ? 'info'
                        : 'brand'
                    }
                  >
                    {mg.group_type === ModifierGroupType.VARIANT_SIZE
                      ? 'Portion Size'
                      : 'Add-On'}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Min required: {mg.min_select} · Max allowed: {mg.max_select}
                </p>
                <ul className="mt-3 space-y-1.5 text-sm">
                  {mg.options.map((opt) => (
                    <li
                      key={opt.id}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5"
                    >
                      <span>{opt.name}</span>
                      <span className="font-medium text-slate-700">
                        +{formatMoney(opt.price_delta_minor, currencyCode)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'structure' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Kitchen Stations (Menu Groups)
            </h2>
            <form onSubmit={createGroup} className="flex gap-2">
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="e.g. Hot Kitchen, Bar & Drinks"
                required
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <Button type="submit" isLoading={saving}>
                Add
              </Button>
            </form>
            <ul className="divide-y divide-slate-100 text-sm">
              {groups.map((g) => (
                <li key={g.id} className="py-2.5 font-medium text-slate-800">
                  {g.name}
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Menu Categories
            </h2>
            <form onSubmit={createCategory} className="space-y-2.5">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="e.g. Starters, Main Course"
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  value={newCatGroupId}
                  onChange={(e) => setNewCatGroupId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {groups.length === 0 ? (
                    <option value="" disabled>
                      Select kitchen station...
                    </option>
                  ) : (
                    groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        Station: {g.name}
                      </option>
                    ))
                  )}
                </select>
                <select
                  value={newCatTaxId}
                  onChange={(e) => setNewCatTaxId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Default Restaurant Tax</option>
                  {taxSlabs.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({(t.total_rate_bps / 100).toFixed(1)}%)
                    </option>
                  ))}
                </select>
              </div>
              <Button type="submit" isLoading={saving} disabled={!newCatGroupId}>
                Add Category
              </Button>
            </form>
            <ul className="divide-y divide-slate-100 text-sm">
              {categories.map((c, idx) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-slate-800">{c.name}</span>
                    <span className="ml-2 text-xs text-slate-500">
                      {c.group?.name ?? ''}
                      {c.tax_slab ? ` · ${c.tax_slab.name}` : ''}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={saving || idx === 0}
                      onClick={() => void moveCategory(idx, -1)}
                      title="Move category up"
                      aria-label={`Move ${c.name} up`}
                      className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={saving || idx === categories.length - 1}
                      onClick={() => void moveCategory(idx, 1)}
                      title="Move category down"
                      aria-label={`Move ${c.name} down`}
                      className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Add / Edit Dish Modal */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={editingItem ? 'Edit Dish' : 'Add New Dish'}
        maxWidthClass="sm:max-w-2xl"
      >
        <form onSubmit={saveDish} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Dish Name *
              </label>
              <input
                type="text"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Category *
              </label>
              <select
                value={itemCategoryId}
                onChange={(e) => setItemCategoryId(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Base Price ({currencyCode}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={itemPriceMajor}
                onChange={(e) => setItemPriceMajor(e.target.value)}
                required
                placeholder="220.00"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Dietary Tag
              </label>
              <select
                value={itemDietary}
                onChange={(e) => setItemDietary(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value={DietaryType.VEG}>Veg</option>
                <option value={DietaryType.NON_VEG}>Non-Veg</option>
                <option value={DietaryType.EGG}>Egg</option>
                <option value={DietaryType.VEGAN}>Vegan</option>
                <option value={DietaryType.JAIN}>Jain</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Item Code (Optional)
              </label>
              <input
                type="text"
                value={itemCode}
                onChange={(e) => setItemCode(e.target.value)}
                placeholder="S01"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Prep Time (mins)
              </label>
              <input
                type="number"
                min="1"
                max="180"
                value={itemPrepMins}
                onChange={(e) => setItemPrepMins(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Description
              </label>
              <textarea
                rows={2}
                value={itemDesc}
                onChange={(e) => setItemDesc(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Stock Mode
              </label>
              <select
                value={itemStockMode}
                onChange={(e) =>
                  setItemStockMode(
                    e.target.value as 'MANUAL_TOGGLE' | 'COUNTABLE'
                  )
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value={StockMode.MANUAL_TOGGLE}>
                  Manual In-Stock Toggle
                </option>
                <option value={StockMode.COUNTABLE}>
                  Countable Units (Auto Sold-Out)
                </option>
              </select>
            </div>

            {itemStockMode === StockMode.COUNTABLE && (
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Available Units
                </label>
                <input
                  type="number"
                  min="0"
                  value={itemStockCount}
                  onChange={(e) => setItemStockCount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Allergen Tags (comma separated)
              </label>
              <input
                type="text"
                value={itemAllergens}
                onChange={(e) => setItemAllergens(e.target.value)}
                placeholder="DAIRY, NUTS, GLUTEN"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Dish Photo (Upload or URL)
              </label>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingImage ? 'Uploading...' : 'Upload Image'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
                <input
                  type="url"
                  value={itemImageUrl}
                  onChange={(e) => setItemImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={itemBestseller}
                onChange={(e) => setItemBestseller(e.target.checked)}
                className="rounded border-slate-300 text-brand"
              />
              Mark as Bestseller
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={itemDeliveryAvail}
                onChange={(e) => setItemDeliveryAvail(e.target.checked)}
                className="rounded border-slate-300 text-brand"
              />
              Available for future Home Delivery
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setItemModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              {editingItem ? 'Save Dish' : 'Create Dish'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Link Modifiers Modal */}
      <Modal
        open={Boolean(linkModalItem)}
        onClose={() => setLinkModalItem(null)}
        title={`Modifiers for ${linkModalItem?.name ?? ''}`}
        subtitle="Select which Portion Sizes and Add-On groups appear on this dish."
      >
        <div className="space-y-2">
          {modifierGroups.map((mg) => {
            const checked = linkedGroupIds.includes(mg.id);
            return (
              <label
                key={mg.id}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setLinkedGroupIds((prev) =>
                        checked
                          ? prev.filter((id) => id !== mg.id)
                          : [...prev, mg.id]
                      )
                    }
                    className="rounded border-slate-300 text-brand"
                  />
                  <span className="font-medium text-slate-900">{mg.name}</span>
                </div>
                <Badge
                  variant={
                    mg.group_type === ModifierGroupType.VARIANT_SIZE
                      ? 'info'
                      : 'brand'
                  }
                >
                  {mg.group_type === ModifierGroupType.VARIANT_SIZE
                    ? 'Portion Size'
                    : 'Add-On'}
                </Badge>
              </label>
            );
          })}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setLinkModalItem(null)}>
            Cancel
          </Button>
          <Button onClick={saveLinkedModifiers} isLoading={saving}>
            Save Modifiers
          </Button>
        </div>
      </Modal>

      {/* Create Modifier Group Modal (Distinct labels per group_type) */}
      <Modal
        open={modModalOpen}
        onClose={() => setModModalOpen(false)}
        title={
          modGroupType === ModifierGroupType.VARIANT_SIZE
            ? 'New Portion Size Group'
            : 'New Add-On Group'
        }
        subtitle={
          modGroupType === ModifierGroupType.VARIANT_SIZE
            ? 'Define required dish sizes or variants (e.g. Half, Full, Large).'
            : 'Define optional extras (e.g. Extra Cheese, Dips, Toppings).'
        }
      >
        <form onSubmit={saveModifierGroup} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Group Name *
            </label>
            <input
              type="text"
              value={modGroupName}
              onChange={(e) => setModGroupName(e.target.value)}
              placeholder={
                modGroupType === ModifierGroupType.VARIANT_SIZE
                  ? 'e.g. Portion Size'
                  : 'e.g. Extra Toppings'
              }
              required
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Min Required (0 = optional)
              </label>
              <input
                type="number"
                min="0"
                value={modMinSelect}
                onChange={(e) => setModMinSelect(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Max Allowed
              </label>
              <input
                type="number"
                min="1"
                value={modMaxSelect}
                onChange={(e) => setModMaxSelect(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">
              {modGroupType === ModifierGroupType.VARIANT_SIZE
                ? 'Size Options & Extra Price'
                : 'Add-On Options & Extra Price'}
            </label>
            {modOptions.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={opt.name}
                  onChange={(e) =>
                    setModOptions((prev) =>
                      prev.map((o, i) =>
                        i === idx ? { ...o, name: e.target.value } : o
                      )
                    )
                  }
                  placeholder={
                    modGroupType === ModifierGroupType.VARIANT_SIZE
                      ? 'e.g. Full (8 pcs)'
                      : 'e.g. Extra Cheese'
                  }
                  required
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={opt.priceMajor}
                  onChange={(e) =>
                    setModOptions((prev) =>
                      prev.map((o, i) =>
                        i === idx ? { ...o, priceMajor: e.target.value } : o
                      )
                    )
                  }
                  placeholder="0"
                  className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setModOptions((prev) => [...prev, { name: '', priceMajor: '0' }])
              }
              className="text-xs font-medium text-brand hover:underline"
            >
              + Add option row
            </button>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Create Group
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
