import {
  ApiErrorCode,
  canTransitionOrder,
  OrderStatus as SharedOrderStatus,
} from '@food-platform/shared';
import { OrderItemKitchenStatus, OrderStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';
import { realtimeBus } from '../../utils/realtime.js';

function formatKdsTicket(
  order: {
    id: string;
    order_number: string;
    order_type: string;
    round_number: number | null;
    pickup_token: string | null;
    customer_name: string | null;
    status: OrderStatus;
    cancel_request_status: string;
    cancel_request_reason: string | null;
    created_at: Date;
    sent_to_kitchen_at: Date | null;
    ready_at: Date | null;
    completed_at: Date | null;
    table_session: {
      id: string;
      session_label: string | null;
      tables: Array<{
        table: {
          id: string;
          table_name: string;
          floor_zone: { name: string };
        };
      }>;
    } | null;
    items: Array<{
      id: string;
      menu_item_id: string;
      menu_group_id: string;
      item_name_snapshot: string;
      quantity: number;
      cooking_note: string | null;
      kitchen_status: OrderItemKitchenStatus;
      modifiers: Array<{
        id: string;
        group_name_snapshot: string;
        option_name_snapshot: string;
      }>;
    }>;
  },
  stationId?: string
) {
  const filteredItems = stationId
    ? order.items.filter((i) => i.menu_group_id === stationId)
    : order.items;

  const tables =
    order.table_session?.tables.map((t) => ({
      id: t.table.id,
      table_name: t.table.table_name,
      floor_name: t.table.floor_zone.name,
    })) ?? [];

  return {
    id: order.id,
    order_number: order.order_number,
    order_type: order.order_type,
    round_number: order.round_number,
    pickup_token: order.pickup_token,
    customer_name: order.customer_name,
    status: order.status,
    cancel_request_status: order.cancel_request_status,
    cancel_request_reason: order.cancel_request_reason,
    sent_to_kitchen_at: order.sent_to_kitchen_at ?? order.created_at,
    ready_at: order.ready_at,
    completed_at: order.completed_at,
    table_session_id: order.table_session?.id ?? null,
    session_label: order.table_session?.session_label ?? null,
    tables,
    items: filteredItems,
  };
}

export async function getKdsTickets(restaurantId: string, stationId?: string) {
  const stations = await prisma.menuGroup.findMany({
    where: { restaurant_id: restaurantId, is_active: true },
    select: { id: true, name: true, sort_order: true },
    orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
  });

  const ticketInclude = {
    table_session: {
      select: {
        id: true,
        session_label: true,
        tables: {
          include: {
            table: {
              select: {
                id: true,
                table_name: true,
                floor_zone: { select: { name: true } },
              },
            },
          },
        },
      },
    },
    items: {
      where: {
        kitchen_status: { not: OrderItemKitchenStatus.VOIDED },
        ...(stationId ? { menu_group_id: stationId } : {}),
      },
      include: {
        modifiers: {
          select: {
            id: true,
            group_name_snapshot: true,
            option_name_snapshot: true,
          },
        },
      },
    },
  };

  const [activeOrders, completedOrders] = await Promise.all([
    prisma.order.findMany({
      where: {
        restaurant_id: restaurantId,
        status: {
          in: [
            OrderStatus.SENT_TO_KITCHEN,
            OrderStatus.COOKING,
            OrderStatus.READY,
          ],
        },
        ...(stationId
          ? {
              items: {
                some: {
                  menu_group_id: stationId,
                  kitchen_status: { not: OrderItemKitchenStatus.VOIDED },
                },
              },
            }
          : {}),
      },
      include: ticketInclude,
      orderBy: [{ sent_to_kitchen_at: 'asc' }, { created_at: 'asc' }],
    }),
    prisma.order.findMany({
      where: {
        restaurant_id: restaurantId,
        status: OrderStatus.SERVED_OR_PICKED_UP,
        ...(stationId
          ? {
              items: {
                some: {
                  menu_group_id: stationId,
                  kitchen_status: { not: OrderItemKitchenStatus.VOIDED },
                },
              },
            }
          : {}),
      },
      include: ticketInclude,
      orderBy: [{ completed_at: 'desc' }, { created_at: 'desc' }],
      take: 20,
    }),
  ]);

  return {
    restaurant_id: restaurantId,
    stations,
    active_tickets: activeOrders.map((o) => formatKdsTicket(o, stationId)),
    completed_tickets: completedOrders.map((o) => formatKdsTicket(o, stationId)),
  };
}

export async function updateKdsOrderStatus(
  restaurantId: string,
  orderId: string,
  action: 'COOKING' | 'READY' | 'SERVED_OR_PICKED_UP' | 'RECALL'
) {
  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, restaurant_id: restaurantId },
    });

    if (!order) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Order ticket not found.');
    }

    if (action === 'RECALL') {
      if (
        order.status !== OrderStatus.READY &&
        order.status !== OrderStatus.SERVED_OR_PICKED_UP
      ) {
        throw new AppError(
          409,
          ApiErrorCode.INVALID_STATE_TRANSITION,
          'Only READY or SERVED tickets can be recalled.'
        );
      }

      // Preserve sent_to_kitchen_at so elapsed SLA timer remains intact
      await tx.orderItem.updateMany({
        where: {
          order_id: order.id,
          kitchen_status: {
            in: [OrderItemKitchenStatus.READY, OrderItemKitchenStatus.SERVED],
          },
        },
        data: { kitchen_status: OrderItemKitchenStatus.COOKING },
      });

      return tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.COOKING,
          ready_at: null,
          completed_at: null,
        },
        include: { items: true },
      });
    }

    const targetStatus = action as OrderStatus;
    if (
      !canTransitionOrder(
        order.status as unknown as SharedOrderStatus,
        targetStatus as unknown as SharedOrderStatus
      )
    ) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        `Cannot transition order from ${order.status} to ${targetStatus}.`
      );
    }

    const itemStatusMap: Record<
      'COOKING' | 'READY' | 'SERVED_OR_PICKED_UP',
      OrderItemKitchenStatus
    > = {
      COOKING: OrderItemKitchenStatus.COOKING,
      READY: OrderItemKitchenStatus.READY,
      SERVED_OR_PICKED_UP: OrderItemKitchenStatus.SERVED,
    };

    await tx.orderItem.updateMany({
      where: {
        order_id: order.id,
        kitchen_status: { not: OrderItemKitchenStatus.VOIDED },
      },
      data: { kitchen_status: itemStatusMap[action] },
    });

    const now = new Date();
    return tx.order.update({
      where: { id: order.id },
      data: {
        status: targetStatus,
        ...(targetStatus === OrderStatus.READY ? { ready_at: now } : {}),
        ...(targetStatus === OrderStatus.SERVED_OR_PICKED_UP
          ? { completed_at: now, ready_at: order.ready_at ?? now }
          : {}),
      },
      include: { items: true },
    });
  });

  realtimeBus.publish('kds:item_updated', {
    restaurantId,
    orderId: updated.id,
    tableSessionId: updated.table_session_id,
  });

  if (updated.table_session_id) {
    realtimeBus.publish('session:updated', {
      restaurantId,
      tableSessionId: updated.table_session_id,
    });
  }

  return { order: updated };
}

export async function updateKdsOrderItemStatus(
  restaurantId: string,
  orderItemId: string,
  nextStatus: 'QUEUED' | 'COOKING' | 'READY' | 'SERVED'
) {
  const result = await prisma.$transaction(async (tx) => {
    const item = await tx.orderItem.findFirst({
      where: {
        id: orderItemId,
        order: { restaurant_id: restaurantId },
      },
      include: { order: true },
    });

    if (!item) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Order item not found.');
    }

    if (item.kitchen_status === OrderItemKitchenStatus.VOIDED) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        'Cannot update a voided order item.'
      );
    }

    if (
      item.order.status === OrderStatus.WAITING_CONFIRMATION ||
      item.order.status === OrderStatus.AWAITING_PAYMENT ||
      item.order.status === OrderStatus.AWAITING_COUNTER_PAYMENT ||
      item.order.status === OrderStatus.CANCELLED ||
      item.order.status === OrderStatus.REJECTED
    ) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        `Cannot update kitchen item while order is ${item.order.status}.`
      );
    }

    const updatedItem = await tx.orderItem.update({
      where: { id: item.id },
      data: { kitchen_status: nextStatus as OrderItemKitchenStatus },
    });

    // Recompute parent order status from active sibling items
    const activeSiblings = await tx.orderItem.findMany({
      where: {
        order_id: item.order_id,
        kitchen_status: { not: OrderItemKitchenStatus.VOIDED },
      },
      select: { kitchen_status: true },
    });

    const statuses = activeSiblings.map((s) => s.kitchen_status);
    let nextOrderStatus: OrderStatus = OrderStatus.SENT_TO_KITCHEN;

    if (statuses.every((s) => s === OrderItemKitchenStatus.SERVED)) {
      nextOrderStatus = OrderStatus.SERVED_OR_PICKED_UP;
    } else if (
      statuses.every(
        (s) =>
          s === OrderItemKitchenStatus.READY ||
          s === OrderItemKitchenStatus.SERVED
      )
    ) {
      nextOrderStatus = OrderStatus.READY;
    } else if (
      statuses.some(
        (s) =>
          s === OrderItemKitchenStatus.COOKING ||
          s === OrderItemKitchenStatus.READY ||
          s === OrderItemKitchenStatus.SERVED
      )
    ) {
      nextOrderStatus = OrderStatus.COOKING;
    }

    const now = new Date();
    const updatedOrder = await tx.order.update({
      where: { id: item.order_id },
      data: {
        status: nextOrderStatus,
        ...(nextOrderStatus === OrderStatus.READY
          ? { ready_at: item.order.ready_at ?? now, completed_at: null }
          : {}),
        ...(nextOrderStatus === OrderStatus.SERVED_OR_PICKED_UP
          ? {
              ready_at: item.order.ready_at ?? now,
              completed_at: item.order.completed_at ?? now,
            }
          : {}),
        ...(nextOrderStatus === OrderStatus.COOKING ||
        nextOrderStatus === OrderStatus.SENT_TO_KITCHEN
          ? { ready_at: null, completed_at: null }
          : {}),
      },
    });

    return { item: updatedItem, order: updatedOrder };
  });

  realtimeBus.publish('kds:item_updated', {
    restaurantId,
    orderId: result.order.id,
    tableSessionId: result.order.table_session_id,
  });

  if (result.order.table_session_id) {
    realtimeBus.publish('session:updated', {
      restaurantId,
      tableSessionId: result.order.table_session_id,
    });
  }

  return result;
}
