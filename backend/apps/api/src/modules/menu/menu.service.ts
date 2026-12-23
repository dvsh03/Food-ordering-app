import {
  ApiErrorCode,
  type CreateMenuCategoryInput,
  type CreateMenuGroupInput,
  type CreateMenuItemInput,
  type CreateModifierGroupInput,
  type KdsStockToggleInput,
  type LinkItemModifiersInput,
  type UpdateMenuCategoryInput,
  type UpdateMenuGroupInput,
  type UpdateMenuItemInput,
  type UpdateModifierGroupInput,
  type UpsertModifierOptionInput,
} from '@food-platform/shared';
import { StockMode } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';
import { menuCache } from '../../utils/menu-cache.js';
import { realtimeBus } from '../../utils/realtime.js';

// ==========================================
// MENU GROUPS (Kitchen Stations)
// ==========================================

export async function listMenuGroups(restaurantId: string) {
  return prisma.menuGroup.findMany({
    where: { restaurant_id: restaurantId, is_active: true },
    orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
  });
}

export async function createMenuGroup(
  restaurantId: string,
  input: CreateMenuGroupInput
) {
  const group = await prisma.menuGroup.create({
    data: { restaurant_id: restaurantId, ...input },
  });
  menuCache.invalidate(restaurantId);
  return group;
}

export async function updateMenuGroup(
  restaurantId: string,
  groupId: string,
  input: UpdateMenuGroupInput
) {
  const existing = await prisma.menuGroup.findFirst({
    where: { id: groupId, restaurant_id: restaurantId },
  });
  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Menu group not found.');
  }

  const updated = await prisma.menuGroup.update({
    where: { id: groupId },
    data: input,
  });
  menuCache.invalidate(restaurantId);
  return updated;
}

export async function deleteMenuGroup(restaurantId: string, groupId: string) {
  const existing = await prisma.menuGroup.findFirst({
    where: { id: groupId, restaurant_id: restaurantId },
  });
  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Menu group not found.');
  }

  await prisma.menuGroup.update({
    where: { id: groupId },
    data: { is_active: false },
  });
  menuCache.invalidate(restaurantId);
  return { deleted: true, id: groupId };
}

// ==========================================
// MENU CATEGORIES
// ==========================================

export async function listMenuCategories(restaurantId: string) {
  return prisma.menuCategory.findMany({
    where: { restaurant_id: restaurantId, is_active: true },
    include: {
      group: { select: { id: true, name: true } },
      tax_slab: { select: { id: true, name: true, total_rate_bps: true } },
    },
    orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
  });
}

export async function createMenuCategory(
  restaurantId: string,
  input: CreateMenuCategoryInput
) {
  const group = await prisma.menuGroup.findFirst({
    where: { id: input.group_id, restaurant_id: restaurantId, is_active: true },
  });
  if (!group) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Menu group not found.');
  }

  if (input.tax_slab_id) {
    const slab = await prisma.taxSlab.findFirst({
      where: {
        id: input.tax_slab_id,
        restaurant_id: restaurantId,
        is_active: true,
      },
    });
    if (!slab) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Tax slab not found.');
    }
  }

  const category = await prisma.menuCategory.create({
    data: {
      restaurant_id: restaurantId,
      group_id: input.group_id,
      tax_slab_id: input.tax_slab_id ?? null,
      name: input.name,
      sort_order: input.sort_order,
      is_active: input.is_active,
    },
  });
  menuCache.invalidate(restaurantId);
  return category;
}

export async function updateMenuCategory(
  restaurantId: string,
  categoryId: string,
  input: UpdateMenuCategoryInput
) {
  const existing = await prisma.menuCategory.findFirst({
    where: { id: categoryId, restaurant_id: restaurantId },
  });
  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Menu category not found.');
  }

  if (input.group_id) {
    const group = await prisma.menuGroup.findFirst({
      where: { id: input.group_id, restaurant_id: restaurantId, is_active: true },
    });
    if (!group) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Menu group not found.');
    }
  }

  if (input.tax_slab_id) {
    const slab = await prisma.taxSlab.findFirst({
      where: {
        id: input.tax_slab_id,
        restaurant_id: restaurantId,
        is_active: true,
      },
    });
    if (!slab) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Tax slab not found.');
    }
  }

  const updated = await prisma.menuCategory.update({
    where: { id: categoryId },
    data: input,
  });
  menuCache.invalidate(restaurantId);
  return updated;
}

export async function deleteMenuCategory(
  restaurantId: string,
  categoryId: string
) {
  const existing = await prisma.menuCategory.findFirst({
    where: { id: categoryId, restaurant_id: restaurantId },
  });
  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Menu category not found.');
  }

  await prisma.menuCategory.update({
    where: { id: categoryId },
    data: { is_active: false },
  });
  menuCache.invalidate(restaurantId);
  return { deleted: true, id: categoryId };
}

// ==========================================
// MENU ITEMS
// ==========================================

export async function listMenuItems(restaurantId: string) {
  return prisma.menuItem.findMany({
    where: { restaurant_id: restaurantId, is_active: true },
    include: {
      category: { select: { id: true, name: true, group_id: true } },
      modifier_groups: {
        orderBy: { sort_order: 'asc' },
        include: {
          modifier_group: {
            include: {
              options: { orderBy: { sort_order: 'asc' } },
            },
          },
        },
      },
    },
    orderBy: [{ name: 'asc' }],
  });
}

export async function createMenuItem(
  restaurantId: string,
  input: CreateMenuItemInput
) {
  const category = await prisma.menuCategory.findFirst({
    where: {
      id: input.category_id,
      restaurant_id: restaurantId,
      is_active: true,
    },
  });
  if (!category) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Menu category not found.');
  }

  const computedInStock =
    input.stock_mode === StockMode.COUNTABLE &&
    input.stock_count !== undefined &&
    input.stock_count !== null &&
    input.stock_count <= 0
      ? false
      : input.is_in_stock;

  const item = await prisma.menuItem.create({
    data: {
      restaurant_id: restaurantId,
      category_id: input.category_id,
      item_code: input.item_code ?? null,
      name: input.name,
      description: input.description ?? null,
      image_url: input.image_url ?? null,
      base_price_minor: input.base_price_minor,
      dietary_type: input.dietary_type,
      allergen_tags: input.allergen_tags,
      prep_time_minutes: input.prep_time_minutes,
      is_bestseller: input.is_bestseller,
      stock_mode: input.stock_mode,
      stock_count:
        input.stock_mode === StockMode.COUNTABLE
          ? (input.stock_count ?? 0)
          : null,
      is_in_stock: computedInStock,
      is_active: input.is_active,
      available_for_delivery: input.available_for_delivery,
    },
  });
  menuCache.invalidate(restaurantId);
  return item;
}

export async function updateMenuItem(
  restaurantId: string,
  itemId: string,
  input: UpdateMenuItemInput
) {
  const existing = await prisma.menuItem.findFirst({
    where: { id: itemId, restaurant_id: restaurantId },
  });
  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Menu item not found.');
  }

  if (input.category_id) {
    const cat = await prisma.menuCategory.findFirst({
      where: {
        id: input.category_id,
        restaurant_id: restaurantId,
        is_active: true,
      },
    });
    if (!cat) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Menu category not found.');
    }
  }

  const nextStockMode = input.stock_mode ?? existing.stock_mode;
  const nextStockCount =
    nextStockMode === StockMode.COUNTABLE
      ? (input.stock_count !== undefined ? input.stock_count : existing.stock_count)
      : null;

  let nextInStock = input.is_in_stock ?? existing.is_in_stock;
  if (
    nextStockMode === StockMode.COUNTABLE &&
    nextStockCount !== null &&
    nextStockCount <= 0
  ) {
    nextInStock = false;
  }

  const updated = await prisma.menuItem.update({
    where: { id: itemId },
    data: {
      ...input,
      stock_count: nextStockCount,
      is_in_stock: nextInStock,
    },
  });
  menuCache.invalidate(restaurantId);
  realtimeBus.publish('menu:stock_changed', {
    restaurantId,
    menuItemId: updated.id,
    isInStock: updated.is_in_stock,
    stockCount: updated.stock_count,
  });
  return updated;
}

export async function deleteMenuItem(restaurantId: string, itemId: string) {
  const existing = await prisma.menuItem.findFirst({
    where: { id: itemId, restaurant_id: restaurantId },
  });
  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Menu item not found.');
  }

  await prisma.menuItem.update({
    where: { id: itemId },
    data: { is_active: false },
  });
  menuCache.invalidate(restaurantId);
  return { deleted: true, id: itemId };
}

export async function linkItemModifiers(
  restaurantId: string,
  itemId: string,
  input: LinkItemModifiersInput
) {
  const item = await prisma.menuItem.findFirst({
    where: { id: itemId, restaurant_id: restaurantId, is_active: true },
  });
  if (!item) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Menu item not found.');
  }

  const groupIds = input.modifier_groups.map((g) => g.modifier_group_id);
  if (groupIds.length > 0) {
    const validGroups = await prisma.modifierGroup.findMany({
      where: {
        id: { in: groupIds },
        restaurant_id: restaurantId,
        is_active: true,
      },
      select: { id: true },
    });
    if (validGroups.length !== new Set(groupIds).size) {
      throw new AppError(
        404,
        ApiErrorCode.NOT_FOUND,
        'One or more modifier groups were not found.'
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.menuItemModifierGroup.deleteMany({
      where: { menu_item_id: itemId },
    });

    if (input.modifier_groups.length > 0) {
      await tx.menuItemModifierGroup.createMany({
        data: input.modifier_groups.map((g) => ({
          menu_item_id: itemId,
          modifier_group_id: g.modifier_group_id,
          sort_order: g.sort_order,
        })),
      });
    }
  });

  menuCache.invalidate(restaurantId);
  return prisma.menuItem.findUnique({
    where: { id: itemId },
    include: {
      modifier_groups: {
        orderBy: { sort_order: 'asc' },
        include: { modifier_group: { include: { options: true } } },
      },
    },
  });
}

// ==========================================
// MODIFIER GROUPS & OPTIONS
// ==========================================

export async function listModifierGroups(restaurantId: string) {
  return prisma.modifierGroup.findMany({
    where: { restaurant_id: restaurantId, is_active: true },
    include: {
      options: { orderBy: [{ sort_order: 'asc' }, { name: 'asc' }] },
    },
    orderBy: [{ group_type: 'asc' }, { name: 'asc' }],
  });
}

export async function createModifierGroup(
  restaurantId: string,
  input: CreateModifierGroupInput
) {
  const group = await prisma.modifierGroup.create({
    data: {
      restaurant_id: restaurantId,
      name: input.name,
      group_type: input.group_type,
      min_select: input.min_select,
      max_select: input.max_select,
      options: {
        create: input.options.map((opt) => ({
          name: opt.name,
          price_delta_minor: opt.price_delta_minor,
          is_in_stock: opt.is_in_stock,
          sort_order: opt.sort_order,
        })),
      },
    },
    include: { options: { orderBy: { sort_order: 'asc' } } },
  });
  menuCache.invalidate(restaurantId);
  return group;
}

export async function updateModifierGroup(
  restaurantId: string,
  groupId: string,
  input: UpdateModifierGroupInput
) {
  const existing = await prisma.modifierGroup.findFirst({
    where: { id: groupId, restaurant_id: restaurantId, is_active: true },
  });
  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Modifier group not found.');
  }

  const nextMin = input.min_select ?? existing.min_select;
  const nextMax = input.max_select ?? existing.max_select;
  if (nextMax < nextMin) {
    throw new AppError(
      400,
      ApiErrorCode.VALIDATION_ERROR,
      'max_select must be greater than or equal to min_select.'
    );
  }

  const updated = await prisma.modifierGroup.update({
    where: { id: groupId },
    data: input,
    include: { options: { orderBy: { sort_order: 'asc' } } },
  });
  menuCache.invalidate(restaurantId);
  return updated;
}

export async function deleteModifierGroup(
  restaurantId: string,
  groupId: string
) {
  const existing = await prisma.modifierGroup.findFirst({
    where: { id: groupId, restaurant_id: restaurantId },
  });
  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Modifier group not found.');
  }

  await prisma.modifierGroup.update({
    where: { id: groupId },
    data: { is_active: false },
  });
  menuCache.invalidate(restaurantId);
  return { deleted: true, id: groupId };
}

export async function addModifierOption(
  restaurantId: string,
  groupId: string,
  input: UpsertModifierOptionInput
) {
  const group = await prisma.modifierGroup.findFirst({
    where: { id: groupId, restaurant_id: restaurantId, is_active: true },
  });
  if (!group) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Modifier group not found.');
  }

  const option = await prisma.modifierOption.create({
    data: {
      modifier_group_id: groupId,
      name: input.name,
      price_delta_minor: input.price_delta_minor,
      is_in_stock: input.is_in_stock,
      sort_order: input.sort_order,
    },
  });
  menuCache.invalidate(restaurantId);
  return option;
}

export async function updateModifierOption(
  restaurantId: string,
  groupId: string,
  optionId: string,
  input: Partial<UpsertModifierOptionInput>
) {
  const option = await prisma.modifierOption.findFirst({
    where: {
      id: optionId,
      modifier_group_id: groupId,
      modifier_group: { restaurant_id: restaurantId },
    },
  });
  if (!option) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Modifier option not found.');
  }

  const updated = await prisma.modifierOption.update({
    where: { id: optionId },
    data: input,
  });
  menuCache.invalidate(restaurantId);
  return updated;
}

export async function deleteModifierOption(
  restaurantId: string,
  groupId: string,
  optionId: string
) {
  const option = await prisma.modifierOption.findFirst({
    where: {
      id: optionId,
      modifier_group_id: groupId,
      modifier_group: { restaurant_id: restaurantId },
    },
  });
  if (!option) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Modifier option not found.');
  }

  await prisma.modifierOption.delete({ where: { id: optionId } });
  menuCache.invalidate(restaurantId);
  return { deleted: true, id: optionId };
}

// ==========================================
// KDS QUICK STOCK TOGGLE ("86")
// ==========================================

export async function toggleItemStockFromKds(
  restaurantId: string,
  itemId: string,
  input: KdsStockToggleInput
) {
  const item = await prisma.menuItem.findFirst({
    where: { id: itemId, restaurant_id: restaurantId, is_active: true },
  });
  if (!item) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Menu item not found.');
  }

  const nextCount =
    item.stock_mode === StockMode.COUNTABLE && input.stock_count !== undefined
      ? input.stock_count
      : item.stock_count;

  const nextInStock =
    item.stock_mode === StockMode.COUNTABLE &&
    nextCount !== null &&
    nextCount <= 0
      ? false
      : input.is_in_stock;

  const updated = await prisma.menuItem.update({
    where: { id: itemId },
    data: {
      is_in_stock: nextInStock,
      ...(item.stock_mode === StockMode.COUNTABLE && input.stock_count !== undefined
        ? { stock_count: nextCount }
        : {}),
    },
    select: {
      id: true,
      name: true,
      stock_mode: true,
      stock_count: true,
      is_in_stock: true,
    },
  });

  menuCache.invalidate(restaurantId);
  realtimeBus.publish('menu:stock_changed', {
    restaurantId,
    menuItemId: updated.id,
    isInStock: updated.is_in_stock,
    stockCount: updated.stock_count,
  });
  return updated;
}
