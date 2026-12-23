import { ApiErrorCode, type ServiceRequestType } from '@food-platform/shared';
import {
  CancelRequestStatus,
  OrderStatus,
  OrderType,
  ServiceRequestStatus,
  TableSessionStatus,
} from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';
import { realtimeBus } from '../../utils/realtime.js';

const SERVICE_COOLDOWN_MS = 60 * 1000; // 60 seconds
const IDLE_WARNING_MINUTES = 90;

export interface SessionCallerContext {
  staff?: { id: string; restaurant_id: string };
  guestSession?: {
    device_token: string;
    restaurant_id: string;
    table_session_id: string;
  };
}

export async function getSessionHub(
  sessionId: string,
  caller: SessionCallerContext
) {
  if (caller.guestSession && caller.guestSession.table_session_id !== sessionId) {
    throw new AppError(
      403,
      ApiErrorCode.FORBIDDEN,
      'You are not authorized to view this table session.'
    );
  }

  const session = await prisma.tableSession.findUnique({
    where: { id: sessionId },
    include: {
      restaurant: {
        select: {
          id: true,
          name: true,
          currency_code: true,
          tax_inclusive_pricing: true,
        },
      },
      tables: {
        include: {
          table: {
            select: {
              id: true,
              table_name: true,
              floor_zone: { select: { id: true, name: true } },
            },
          },
        },
      },
      participants: {
        select: {
          id: true,
          guest_name: true,
          is_host: true,
          joined_at: true,
        },
        orderBy: { joined_at: 'asc' },
      },
      orders: {
        orderBy: [{ round_number: 'asc' }, { created_at: 'asc' }],
        include: {
          entered_by_staff: { select: { id: true, full_name: true } },
          items: {
            include: {
              modifiers: true,
            },
          },
        },
      },
      service_requests: {
        where: { status: ServiceRequestStatus.PENDING },
        orderBy: { requested_at: 'desc' },
      },
      invoices: {
        orderBy: { issued_at: 'desc' },
        take: 1,
      },
    },
  });

  if (!session) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Table session not found.');
  }

  if (caller.staff && session.restaurant_id !== caller.staff.restaurant_id) {
    throw new AppError(
      403,
      ApiErrorCode.FORBIDDEN,
      'Session belongs to another restaurant.'
    );
  }

  const remainingBalanceMinor = Math.max(
    0,
    session.final_total_minor - session.paid_total_minor
  );

  return {
    session: {
      id: session.id,
      session_label: session.session_label,
      status: session.status,
      join_code_plain:
        session.status === TableSessionStatus.OPEN
          ? session.join_code_plain
          : null,
      opened_at: session.opened_at,
      closed_at: session.closed_at,
      subtotal_minor: session.subtotal_minor,
      discount_minor: session.discount_minor,
      discount_type: session.discount_type,
      discount_reason: session.discount_reason,
      tax_total_minor: session.tax_total_minor,
      final_total_minor: session.final_total_minor,
      paid_total_minor: session.paid_total_minor,
      remaining_balance_minor: remainingBalanceMinor,
      restaurant: session.restaurant,
      tables: session.tables.map((t) => ({
        id: t.table.id,
        table_name: t.table.table_name,
        floor_name: t.table.floor_zone.name,
      })),
      participants: session.participants,
      orders: session.orders,
      pending_service_requests: session.service_requests,
      latest_invoice: session.invoices[0] ?? null,
    },
  };
}

export async function getPublicTakeawayOrder(
  orderId: string,
  deviceToken: string
) {
  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      order_type: OrderType.TAKEAWAY,
      placed_by_device_token: deviceToken,
    },
    include: {
      restaurant: { select: { id: true, name: true, currency_code: true } },
      items: { include: { modifiers: true } },
      invoices: {
        orderBy: { issued_at: 'desc' },
        take: 1,
        select: { id: true, invoice_number: true, issued_at: true },
      },
    },
  });

  if (!order) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Takeaway order not found.');
  }

  return { order };
}

export async function createServiceRequest(
  sessionId: string,
  caller: SessionCallerContext,
  requestType: ServiceRequestType
) {
  if (caller.guestSession && caller.guestSession.table_session_id !== sessionId) {
    throw new AppError(
      403,
      ApiErrorCode.FORBIDDEN,
      'You are not authorized for this table session.'
    );
  }

  const session = await prisma.tableSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      restaurant_id: true,
      primary_table_id: true,
      status: true,
    },
  });

  if (!session) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Table session not found.');
  }

  if (caller.staff && session.restaurant_id !== caller.staff.restaurant_id) {
    throw new AppError(403, ApiErrorCode.FORBIDDEN, 'Access denied.');
  }

  if (
    session.status !== TableSessionStatus.OPEN &&
    session.status !== TableSessionStatus.PAYMENT_IN_PROGRESS
  ) {
    throw new AppError(
      409,
      ApiErrorCode.INVALID_STATE_TRANSITION,
      'Service requests can only be sent on an open table session.'
    );
  }

  const latestRequest = await prisma.serviceRequest.findFirst({
    where: { table_session_id: session.id },
    orderBy: { requested_at: 'desc' },
  });

  if (latestRequest) {
    const elapsedMs = Date.now() - latestRequest.requested_at.getTime();
    if (elapsedMs < SERVICE_COOLDOWN_MS) {
      const retryAfterSeconds = Math.ceil(
        (SERVICE_COOLDOWN_MS - elapsedMs) / 1000
      );
      throw new AppError(
        429,
        ApiErrorCode.COOLDOWN_ACTIVE,
        `Please wait ${retryAfterSeconds} seconds before sending another request.`,
        { retry_after_seconds: retryAfterSeconds }
      );
    }
  }

  const request = await prisma.serviceRequest.create({
    data: {
      table_session_id: session.id,
      table_id: session.primary_table_id,
      request_type: requestType,
      status: ServiceRequestStatus.PENDING,
    },
  });

  realtimeBus.publish('table:service_alert', {
    restaurantId: session.restaurant_id,
    tableSessionId: session.id,
    requestId: request.id,
  });

  return { service_request: request };
}

export async function attendServiceRequest(
  restaurantId: string,
  staffId: string,
  requestId: string
) {
  const existing = await prisma.serviceRequest.findFirst({
    where: {
      id: requestId,
      table_session: { restaurant_id: restaurantId },
    },
    include: { table_session: { select: { id: true, restaurant_id: true } } },
  });

  if (!existing) {
    throw new AppError(
      404,
      ApiErrorCode.NOT_FOUND,
      'Service request not found.'
    );
  }

  const updated = await prisma.serviceRequest.update({
    where: { id: requestId },
    data: {
      status: ServiceRequestStatus.ATTENDED,
      attended_by_staff_id: staffId,
      attended_at: new Date(),
    },
  });

  realtimeBus.publish('session:updated', {
    restaurantId,
    tableSessionId: existing.table_session.id,
  });

  return { service_request: updated };
}

export async function getStaffFloorOverview(restaurantId: string) {
  const now = new Date();

  // Auto-cancel expired unpaid takeaway counter orders
  await prisma.order.updateMany({
    where: {
      restaurant_id: restaurantId,
      order_type: OrderType.TAKEAWAY,
      status: {
        in: [OrderStatus.AWAITING_COUNTER_PAYMENT, OrderStatus.AWAITING_PAYMENT],
      },
      expires_at: { lt: now },
    },
    data: {
      status: OrderStatus.CANCELLED,
      cancel_reason: 'Payment window expired',
      cancelled_by_actor: 'SYSTEM',
    },
  });

  const [
    floors,
    pendingApprovalOrders,
    pendingCounterTakeaways,
    pendingCancelRequests,
    pendingServiceRequests,
  ] = await Promise.all([
    prisma.floorZone.findMany({
      where: { restaurant_id: restaurantId },
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
      include: {
        tables: {
          where: { is_active: true },
          orderBy: { table_name: 'asc' },
          include: {
            session_links: {
              where: {
                table_session: {
                  status: {
                    in: [
                      TableSessionStatus.PENDING_OPEN,
                      TableSessionStatus.OPEN,
                      TableSessionStatus.PAYMENT_IN_PROGRESS,
                    ],
                  },
                },
              },
              include: {
                table_session: {
                  include: {
                    orders: {
                      where: {
                        status: {
                          notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED],
                        },
                      },
                      select: { id: true, created_at: true, status: true },
                      orderBy: { created_at: 'desc' },
                    },
                    service_requests: {
                      where: { status: ServiceRequestStatus.PENDING },
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
    prisma.order.findMany({
      where: {
        restaurant_id: restaurantId,
        status: OrderStatus.WAITING_CONFIRMATION,
      },
      include: {
        items: { include: { modifiers: true } },
        table_session: {
          include: {
            tables: {
              include: { table: { select: { id: true, table_name: true } } },
            },
          },
        },
      },
      orderBy: { created_at: 'asc' },
    }),
    prisma.order.findMany({
      where: {
        restaurant_id: restaurantId,
        order_type: OrderType.TAKEAWAY,
        status: OrderStatus.AWAITING_COUNTER_PAYMENT,
      },
      include: { items: { include: { modifiers: true } } },
      orderBy: { created_at: 'asc' },
    }),
    prisma.order.findMany({
      where: {
        restaurant_id: restaurantId,
        cancel_request_status: CancelRequestStatus.PENDING,
      },
      include: {
        items: true,
        table_session: {
          include: {
            tables: {
              include: { table: { select: { id: true, table_name: true } } },
            },
          },
        },
      },
      orderBy: { cancel_requested_at: 'asc' },
    }),
    prisma.serviceRequest.findMany({
      where: {
        status: ServiceRequestStatus.PENDING,
        table_session: { restaurant_id: restaurantId },
      },
      include: {
        table: { select: { id: true, table_name: true } },
      },
      orderBy: { requested_at: 'asc' },
    }),
  ]);

  const nowMs = now.getTime();
  const formattedFloors = floors.map((floor) => ({
    id: floor.id,
    name: floor.name,
    tables: floor.tables.map((table) => {
      const activeSessions = table.session_links.map((link) => {
        const s = link.table_session;
        const lastOrderAt = s.orders[0]?.created_at ?? s.opened_at;
        const idleMinutes = Math.floor(
          (nowMs - lastOrderAt.getTime()) / 60000
        );
        return {
          id: s.id,
          session_label: s.session_label,
          status: s.status,
          final_total_minor: s.final_total_minor,
          paid_total_minor: s.paid_total_minor,
          opened_at: s.opened_at,
          idle_minutes: idleMinutes,
          is_idle_warning:
            s.status === TableSessionStatus.OPEN &&
            idleMinutes >= IDLE_WARNING_MINUTES,
          pending_service_count: s.service_requests.length,
        };
      });

      return {
        id: table.id,
        table_name: table.table_name,
        seat_capacity: table.seat_capacity,
        active_sessions: activeSessions,
      };
    }),
  }));

  return {
    floors: formattedFloors,
    pending_approval_orders: pendingApprovalOrders,
    pending_counter_takeaways: pendingCounterTakeaways,
    pending_cancel_requests: pendingCancelRequests,
    pending_service_requests: pendingServiceRequests,
  };
}

export async function moveTableSession(
  restaurantId: string,
  sessionId: string,
  targetTableId: string
) {
  const updated = await prisma.$transaction(async (tx) => {
    const session = await tx.tableSession.findFirst({
      where: { id: sessionId, restaurant_id: restaurantId },
    });
    if (!session) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Table session not found.');
    }

    if (
      session.status !== TableSessionStatus.OPEN &&
      session.status !== TableSessionStatus.PENDING_OPEN
    ) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        'Only OPEN or PENDING_OPEN table sessions can be moved.'
      );
    }

    await tx.$queryRaw`
      SELECT id FROM tables WHERE id = ${targetTableId} FOR UPDATE
    `;

    const targetTable = await tx.restaurantTable.findFirst({
      where: { id: targetTableId, restaurant_id: restaurantId, is_active: true },
    });
    if (!targetTable) {
      throw new AppError(
        404,
        ApiErrorCode.NOT_FOUND,
        'Target table not found or inactive.'
      );
    }

    const occupied = await tx.tableSessionTable.findFirst({
      where: {
        table_id: targetTableId,
        table_session_id: { not: sessionId },
        table_session: {
          status: {
            in: [
              TableSessionStatus.PENDING_OPEN,
              TableSessionStatus.OPEN,
              TableSessionStatus.PAYMENT_IN_PROGRESS,
            ],
          },
        },
      },
    });

    if (occupied) {
      throw new AppError(
        409,
        'TARGET_TABLE_OCCUPIED',
        `${targetTable.table_name} already has an active session.`
      );
    }

    await tx.tableSessionTable.deleteMany({
      where: { table_session_id: sessionId },
    });

    await tx.tableSessionTable.create({
      data: { table_session_id: sessionId, table_id: targetTableId },
    });

    await tx.serviceRequest.updateMany({
      where: {
        table_session_id: sessionId,
        status: ServiceRequestStatus.PENDING,
      },
      data: { table_id: targetTableId },
    });

    return tx.tableSession.update({
      where: { id: sessionId },
      data: { primary_table_id: targetTableId },
      include: {
        tables: {
          include: {
            table: { select: { id: true, table_name: true } },
          },
        },
      },
    });
  });

  realtimeBus.publish('session:updated', {
    restaurantId,
    tableSessionId: updated.id,
  });

  return { session: updated };
}

export async function mergeTablesIntoSession(
  restaurantId: string,
  primarySessionId: string,
  tableIds: readonly string[]
) {
  const uniqueTableIds = Array.from(new Set(tableIds));
  if (uniqueTableIds.length === 0) {
    throw new AppError(
      400,
      ApiErrorCode.VALIDATION_ERROR,
      'At least one table_id is required to merge.'
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const session = await tx.tableSession.findFirst({
      where: { id: primarySessionId, restaurant_id: restaurantId },
    });
    if (!session) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Table session not found.');
    }

    if (session.status !== TableSessionStatus.OPEN) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        'Only OPEN table sessions can merge additional tables.'
      );
    }

    const targetTables = await tx.restaurantTable.findMany({
      where: {
        id: { in: uniqueTableIds },
        restaurant_id: restaurantId,
        is_active: true,
      },
    });

    if (targetTables.length !== uniqueTableIds.length) {
      throw new AppError(
        404,
        ApiErrorCode.NOT_FOUND,
        'One or more target tables were not found.'
      );
    }

    const conflicting = await tx.tableSessionTable.findFirst({
      where: {
        table_id: { in: uniqueTableIds },
        table_session_id: { not: primarySessionId },
        table_session: {
          status: {
            in: [
              TableSessionStatus.PENDING_OPEN,
              TableSessionStatus.OPEN,
              TableSessionStatus.PAYMENT_IN_PROGRESS,
            ],
          },
        },
      },
      include: { table: { select: { table_name: true } } },
    });

    if (conflicting) {
      throw new AppError(
        409,
        'TARGET_TABLE_OCCUPIED',
        `${conflicting.table.table_name} already belongs to another active session.`
      );
    }

    for (const tableId of uniqueTableIds) {
      await tx.tableSessionTable.upsert({
        where: {
          table_session_id_table_id: {
            table_session_id: primarySessionId,
            table_id: tableId,
          },
        },
        create: {
          table_session_id: primarySessionId,
          table_id: tableId,
        },
        update: {},
      });
    }

    return tx.tableSession.findUnique({
      where: { id: primarySessionId },
      include: {
        tables: {
          include: {
            table: { select: { id: true, table_name: true } },
          },
        },
      },
    });
  });

  realtimeBus.publish('session:updated', {
    restaurantId,
    tableSessionId: primarySessionId,
  });

  return { session: updated };
}
