import { ApiErrorCode } from '@food-platform/shared';
import { Prisma, StockMode } from '@prisma/client';
import { AppError } from './app-error.js';
import { menuCache } from './menu-cache.js';
import { realtimeBus } from './realtime.js';

export interface StockAdjustmentItem {
  menuItemId: string;
  quantity: number;
}

/**
 * Atomically deducts COUNTABLE stock inside an active transaction.
 * Rolls back cleanly with 409 ITEM_OUT_OF_STOCK if concurrent orders exhausted stock.
 */
export async function deductCountableStockInTx(
  tx: Prisma.TransactionClient,
  restaurantId: string,
  items: readonly StockAdjustmentItem[]
): Promise<Array<{ menuItemId: string; isInStock: boolean; stockCount: number | null }>> {
  const qtyByItem = new Map<string, number>();
  for (const item of items) {
    qtyByItem.set(
      item.menuItemId,
      (qtyByItem.get(item.menuItemId) ?? 0) + item.quantity
    );
  }

  const menuItems = await tx.menuItem.findMany({
    where: { id: { in: Array.from(qtyByItem.keys()) } },
    select: {
      id: true,
      name: true,
      stock_mode: true,
      stock_count: true,
      is_in_stock: true,
    },
  });

  const changes: Array<{
    menuItemId: string;
    isInStock: boolean;
    stockCount: number | null;
  }> = [];

  for (const menuItem of menuItems) {
    const requestedQty = qtyByItem.get(menuItem.id) ?? 0;
    if (requestedQty <= 0) continue;

    if (!menuItem.is_in_stock) {
      throw new AppError(
        409,
        ApiErrorCode.ITEM_OUT_OF_STOCK,
        `${menuItem.name} just sold out.`,
        [{ menu_item_id: menuItem.id, name: menuItem.name }]
      );
    }

    if (menuItem.stock_mode === StockMode.COUNTABLE) {
      const updatedCountRows = await tx.$executeRaw`
        UPDATE menu_items
        SET stock_count = stock_count - ${requestedQty},
            is_in_stock = CASE WHEN (stock_count - ${requestedQty}) <= 0 THEN false ELSE true END
        WHERE id = ${menuItem.id}
          AND stock_mode = 'COUNTABLE'::"StockMode"
          AND stock_count >= ${requestedQty}
          AND is_in_stock = true
      `;

      if (updatedCountRows === 0) {
        throw new AppError(
          409,
          ApiErrorCode.ITEM_OUT_OF_STOCK,
          `${menuItem.name} does not have enough stock remaining.`,
          [{ menu_item_id: menuItem.id, name: menuItem.name }]
        );
      }

      const refreshed = await tx.menuItem.findUniqueOrThrow({
        where: { id: menuItem.id },
        select: { is_in_stock: true, stock_count: true },
      });

      changes.push({
        menuItemId: menuItem.id,
        isInStock: refreshed.is_in_stock,
        stockCount: refreshed.stock_count,
      });
    }
  }

  if (changes.length > 0) {
    menuCache.invalidate(restaurantId);
  }

  return changes;
}

/**
 * Restores COUNTABLE stock on pre-cooking cancellations/rejections.
 */
export async function restoreCountableStockInTx(
  tx: Prisma.TransactionClient,
  restaurantId: string,
  items: readonly StockAdjustmentItem[]
): Promise<Array<{ menuItemId: string; isInStock: boolean; stockCount: number | null }>> {
  const qtyByItem = new Map<string, number>();
  for (const item of items) {
    qtyByItem.set(
      item.menuItemId,
      (qtyByItem.get(item.menuItemId) ?? 0) + item.quantity
    );
  }

  const menuItems = await tx.menuItem.findMany({
    where: {
      id: { in: Array.from(qtyByItem.keys()) },
      stock_mode: StockMode.COUNTABLE,
    },
    select: { id: true },
  });

  const changes: Array<{
    menuItemId: string;
    isInStock: boolean;
    stockCount: number | null;
  }> = [];

  for (const item of menuItems) {
    const restoreQty = qtyByItem.get(item.id) ?? 0;
    if (restoreQty <= 0) continue;

    await tx.$executeRaw`
      UPDATE menu_items
      SET stock_count = COALESCE(stock_count, 0) + ${restoreQty},
          is_in_stock = true
      WHERE id = ${item.id}
        AND stock_mode = 'COUNTABLE'::"StockMode"
    `;

    const refreshed = await tx.menuItem.findUniqueOrThrow({
      where: { id: item.id },
      select: { is_in_stock: true, stock_count: true },
    });

    changes.push({
      menuItemId: item.id,
      isInStock: refreshed.is_in_stock,
      stockCount: refreshed.stock_count,
    });
  }

  if (changes.length > 0) {
    menuCache.invalidate(restaurantId);
  }

  return changes;
}

export function broadcastStockChanges(
  restaurantId: string,
  changes: ReadonlyArray<{
    menuItemId: string;
    isInStock: boolean;
    stockCount: number | null;
  }>
): void {
  for (const change of changes) {
    realtimeBus.publish('menu:stock_changed', {
      restaurantId,
      menuItemId: change.menuItemId,
      isInStock: change.isInStock,
      stockCount: change.stockCount,
    });
  }
}
