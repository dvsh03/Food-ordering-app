import crypto from 'node:crypto';
import {
  ApiErrorCode,
  calculateLineTotal,
  calculateTax,
  type CreateOrderInput,
  type JoinTableSessionInput,
  OrderType as SharedOrderType,
} from '@food-platform/shared';
import {
  AuditActorType,
  AuditActionType,
  AuditEntityType,
  AuditReasonCode,
  CancelRequestStatus,
  InvoiceDocType,
  OrderItemKitchenStatus,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  StockMode,
  TableSessionStatus,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';
import { signGuestSessionToken } from '../../utils/auth-tokens.js';
import { nextSequentialDocumentNumber } from '../../utils/invoice-sequence.js';
import {
  computeGroupedTaxBreakdown,
  recomputeTableSessionTotals,
} from '../../utils/order-pricing.js';
import { pinAttemptGuard } from '../../utils/pin-lockout.js';
import { realtimeBus } from '../../utils/realtime.js';
import {
  broadcastStockChanges,
  deductCountableStockInTx,
  restoreCountableStockInTx,
} from '../../utils/stock-deduction.js';
import {
  evaluateStoreAvailability,
  getZonedClock,
} from '../../utils/store-status.js';

const UNDO_WINDOW_MS = 30 * 1000; // 30 seconds
const COUNTER_TAKEAWAY_EXPIRY_MS = 30 * 60 * 1000; // 30 minutes
const MAX_UNAPPROVED_ORDERS_PER_DEVICE = 2;

function generateFourDigitJoinCode(): string {
  return String(crypto.randomInt(1000, 10000));
}

export async function placeOrder(
  input: CreateOrderInput,
  actorStaff?: { id: string; restaurant_id: string }
) {
  // 1. Idempotency check BEFORE opening heavy writes
  const existingByAttempt = await prisma.order.findUnique({
    where: { attempt_id: input.attempt_id },
    include: {
      items: { include: { modifiers: true } },
      restaurant: { select: { currency_code: true } },
      payments: {
        where: { status: PaymentStatus.PENDING },
        orderBy: { created_at: 'desc' },
        take: 1,
      },
    },
  });
  if (existingByAttempt) {
    let guestToken: string | undefined;
    if (
      existingByAttempt.table_session_id &&
      existingByAttempt.placed_by_device_token
    ) {
      guestToken = signGuestSessionToken({
        deviceToken: existingByAttempt.placed_by_device_token,
        restaurantId: existingByAttempt.restaurant_id,
        tableSessionId: existingByAttempt.table_session_id,
      });
    }
    const pendingGwPayment = existingByAttempt.payments[0];
    return {
      order: existingByAttempt,
      ...(guestToken ? { guest_session_token: guestToken } : {}),
      ...(pendingGwPayment?.gateway_order_id
        ? {
            gateway_order: {
              payment_id: pendingGwPayment.id,
              gateway_order_id: pendingGwPayment.gateway_order_id,
              amount_minor: pendingGwPayment.amount_minor,
              currency_code: existingByAttempt.restaurant.currency_code,
            },
          }
        : {}),
      idempotent_replay: true,
    };
  }

  let stockChanges: Array<{
    menuItemId: string;
    isInStock: boolean;
    stockCount: number | null;
  }> = [];

  const txResult = await prisma.$transaction(async (tx) => {
    // Re-check inside transaction in case of exact parallel race
    const raceExisting = await tx.order.findUnique({
      where: { attempt_id: input.attempt_id },
    });
    if (raceExisting) {
      return {
        order: raceExisting,
        guest_session_token: undefined,
        idempotent_replay: true,
        emitEvent: null as null | 'APPROVAL' | 'KDS',
      };
    }

    // 2. Resolve restaurant & table
    let restaurantId: string;
    let resolvedTable: { id: string; table_name: string } | null = null;
    let staffTargetSessionId: string | null = null;

    if (input.order_type === SharedOrderType.DINE_IN) {
      if (actorStaff && input.table_session_id) {
        const session = await tx.tableSession.findFirst({
          where: {
            id: input.table_session_id,
            restaurant_id: actorStaff.restaurant_id,
          },
          include: { primary_table: { select: { id: true, table_name: true } } },
        });
        if (!session) {
          throw new AppError(
            404,
            ApiErrorCode.NOT_FOUND,
            'Table session not found.'
          );
        }
        if (session.status === TableSessionStatus.PAYMENT_IN_PROGRESS) {
          throw new AppError(
            409,
            ApiErrorCode.TABLE_PAYMENT_LOCKED,
            'Payment is currently in progress for this table.'
          );
        }
        if (session.status !== TableSessionStatus.OPEN) {
          throw new AppError(
            409,
            ApiErrorCode.INVALID_STATE_TRANSITION,
            'Table session is not open for new orders.'
          );
        }
        restaurantId = session.restaurant_id;
        resolvedTable = session.primary_table;
        staffTargetSessionId = session.id;
      } else {
        if (!input.table_token) {
          throw new AppError(
            400,
            ApiErrorCode.VALIDATION_ERROR,
            'table_token is required for DINE_IN guest orders.'
          );
        }
        const table = await tx.restaurantTable.findFirst({
          where: { qr_token: input.table_token, is_active: true },
          select: { id: true, table_name: true, restaurant_id: true },
        });
        if (!table) {
          throw new AppError(
            404,
            ApiErrorCode.NOT_FOUND,
            'Invalid or inactive table QR code.'
          );
        }
        restaurantId = table.restaurant_id;
        resolvedTable = { id: table.id, table_name: table.table_name };
      }
    } else {
      // TAKEAWAY
      const restaurant = actorStaff
        ? await tx.restaurant.findUnique({
            where: { id: actorStaff.restaurant_id },
          })
        : input.restaurant_slug
          ? await tx.restaurant.findUnique({
              where: { slug: input.restaurant_slug },
            })
          : await tx.restaurant.findFirst({
              orderBy: { created_at: 'asc' },
            });

      if (!restaurant) {
        throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Restaurant not found.');
      }
      restaurantId = restaurant.id;
    }

    const restaurant = await tx.restaurant.findUniqueOrThrow({
      where: { id: restaurantId },
      include: {
        operating_hours: true,
        tax_slabs: {
          where: { is_active: true },
          include: { components: true },
        },
      },
    });

    // 3. Store availability & device block check
    const availability = evaluateStoreAvailability(
      restaurant,
      restaurant.operating_hours
    );
    if (availability.is_paused) {
      throw new AppError(
        409,
        ApiErrorCode.RESTAURANT_PAUSED,
        availability.pause_message ?? 'Ordering is temporarily paused.'
      );
    }
    if (!availability.is_open_now) {
      throw new AppError(
        409,
        ApiErrorCode.RESTAURANT_CLOSED,
        'Kitchen is currently closed.'
      );
    }

    const deviceToken = input.device_token ?? null;
    if (!actorStaff) {
      if (!deviceToken) {
        throw new AppError(
          400,
          ApiErrorCode.VALIDATION_ERROR,
          'device_token is required for guest checkout.'
        );
      }

      const blocked = await tx.blockedDevice.findFirst({
        where: {
          restaurant_id: restaurantId,
          device_token: deviceToken,
          blocked_until: { gt: new Date() },
        },
      });
      if (blocked) {
        throw new AppError(
          403,
          ApiErrorCode.DEVICE_BLOCKED,
          'This device has been temporarily restricted from placing orders.'
        );
      }
    }

    // 4. Server-side menu, modifier & stock verification (Zero client price trust!)
    const requestedItemIds = Array.from(
      new Set(input.items.map((i) => i.menu_item_id))
    );
    const dbItems = await tx.menuItem.findMany({
      where: {
        id: { in: requestedItemIds },
        restaurant_id: restaurantId,
        is_active: true,
      },
      include: {
        category: {
          include: {
            group: true,
            tax_slab: { include: { components: true } },
          },
        },
        modifier_groups: {
          where: { modifier_group: { is_active: true } },
          include: {
            modifier_group: {
              include: { options: true },
            },
          },
        },
      },
    });

    const itemMap = new Map(dbItems.map((i) => [i.id, i]));
    const defaultTaxSlab = restaurant.tax_slabs.find((s) => s.is_default);

    // Aggregate quantities per menu_item_id to catch cumulative countable shortage
    const totalQtyPerItem = new Map<string, number>();
    for (const line of input.items) {
      totalQtyPerItem.set(
        line.menu_item_id,
        (totalQtyPerItem.get(line.menu_item_id) ?? 0) + line.quantity
      );
    }

    const outOfStockDetails: Array<{ menu_item_id: string; name: string }> = [];
    for (const [menuItemId, totalQty] of totalQtyPerItem.entries()) {
      const dbItem = itemMap.get(menuItemId);
      if (!dbItem) {
        throw new AppError(
          404,
          ApiErrorCode.NOT_FOUND,
          `Menu item ${menuItemId} was not found or is inactive.`
        );
      }
      const stockInsufficient =
        !dbItem.is_in_stock ||
        (dbItem.stock_mode === StockMode.COUNTABLE &&
          (dbItem.stock_count ?? 0) < totalQty);
      if (stockInsufficient) {
        outOfStockDetails.push({ menu_item_id: dbItem.id, name: dbItem.name });
      }
    }

    if (outOfStockDetails.length > 0) {
      throw new AppError(
        409,
        ApiErrorCode.ITEM_OUT_OF_STOCK,
        `${outOfStockDetails.length} item(s) in your cart are out of stock.`,
        outOfStockDetails
      );
    }

    // Build validated snapshot lines & compute server prices
    interface PreparedOrderItem {
      menu_item_id: string;
      menu_group_id: string;
      item_name_snapshot: string;
      unit_price_snapshot_minor: number;
      tax_rate_bps_snapshot: number;
      tax_slab_name_snapshot: string;
      quantity: number;
      cooking_note: string | null;
      line_total_minor: number;
      modifiers: Array<{
        modifier_option_id: string;
        group_name_snapshot: string;
        option_name_snapshot: string;
        price_delta_snapshot_minor: number;
      }>;
    }

    const preparedItems: PreparedOrderItem[] = [];
    const slabTotals = new Map<
      string,
      {
        name: string;
        rateBps: number;
        components: Array<{ name: string; rateBps: number }>;
        amountMinor: number;
      }
    >();

    for (const line of input.items) {
      const dbItem = itemMap.get(line.menu_item_id)!;
      const selectedOptionSet = new Set(line.modifier_option_ids);

      const selectedModifiers: PreparedOrderItem['modifiers'] = [];
      const optionDeltas: number[] = [];
      let matchedOptionCount = 0;

      for (const link of dbItem.modifier_groups) {
        const group = link.modifier_group;
        const groupOptions = group.options.filter((opt) =>
          selectedOptionSet.has(opt.id)
        );

        matchedOptionCount += groupOptions.length;

        if (
          groupOptions.length < group.min_select ||
          groupOptions.length > group.max_select
        ) {
          throw new AppError(
            400,
            ApiErrorCode.VALIDATION_ERROR,
            `Modifier "${group.name}" for ${dbItem.name} requires ${group.min_select} to ${group.max_select} selection(s).`
          );
        }

        for (const opt of groupOptions) {
          if (!opt.is_in_stock) {
            throw new AppError(
              409,
              ApiErrorCode.ITEM_OUT_OF_STOCK,
              `Option "${opt.name}" for ${dbItem.name} is currently unavailable.`,
              [{ menu_item_id: dbItem.id, name: `${dbItem.name} (${opt.name})` }]
            );
          }
          optionDeltas.push(opt.price_delta_minor);
          selectedModifiers.push({
            modifier_option_id: opt.id,
            group_name_snapshot: group.name,
            option_name_snapshot: opt.name,
            price_delta_snapshot_minor: opt.price_delta_minor,
          });
        }
      }

      if (matchedOptionCount !== selectedOptionSet.size) {
        throw new AppError(
          400,
          ApiErrorCode.VALIDATION_ERROR,
          `Invalid modifier option selected for ${dbItem.name}.`
        );
      }

      const lineTotalMinor = calculateLineTotal(
        dbItem.base_price_minor,
        optionDeltas,
        line.quantity
      );

      const slab = dbItem.category.tax_slab ?? defaultTaxSlab;
      const slabName = slab?.name ?? 'No Tax';
      const slabRateBps = slab?.total_rate_bps ?? 0;

      preparedItems.push({
        menu_item_id: dbItem.id,
        menu_group_id: dbItem.category.group_id,
        item_name_snapshot: dbItem.name,
        unit_price_snapshot_minor: dbItem.base_price_minor,
        tax_rate_bps_snapshot: slabRateBps,
        tax_slab_name_snapshot: slabName,
        quantity: line.quantity,
        cooking_note: line.cooking_note ?? null,
        line_total_minor: lineTotalMinor,
        modifiers: selectedModifiers,
      });

      const slabKey = `${slabName}::${slabRateBps}`;
      const existingSlab = slabTotals.get(slabKey);
      if (existingSlab) {
        existingSlab.amountMinor += lineTotalMinor;
      } else {
        slabTotals.set(slabKey, {
          name: slabName,
          rateBps: slabRateBps,
          components:
            slab?.components.map((c) => ({
              name: c.component_name,
              rateBps: c.rate_bps,
            })) ?? [],
          amountMinor: lineTotalMinor,
        });
      }
    }

    let orderSubtotalMinor = 0;
    let orderTaxMinor = 0;
    let orderGrandTotalMinor = 0;

    for (const slabGroup of slabTotals.values()) {
      const taxCalc = calculateTax(
        slabGroup.amountMinor,
        {
          id: 'slab',
          name: slabGroup.name,
          totalRateBps: slabGroup.rateBps,
          components: slabGroup.components,
        },
        restaurant.tax_inclusive_pricing
      );
      orderSubtotalMinor += taxCalc.taxableBaseMinor;
      orderTaxMinor += taxCalc.totalTaxMinor;
      orderGrandTotalMinor += taxCalc.grossTotalMinor;
    }

    // 5. Session & Anti-Prank Routing (serialize daily order_number / pickup_token cleanly)
    await tx.$queryRaw`
      SELECT id FROM restaurants WHERE id = ${restaurantId} FOR UPDATE
    `;

    // Re-check attempt_id AFTER acquiring row lock so parallel duplicate requests never fail P2002
    const postLockExisting = await tx.order.findUnique({
      where: { attempt_id: input.attempt_id },
      include: { items: { include: { modifiers: true } } },
    });
    if (postLockExisting) {
      return {
        order: postLockExisting,
        guest_session_token: undefined,
        idempotent_replay: true,
        emitEvent: null as null | 'APPROVAL' | 'KDS',
      };
    }

    const now = new Date();
    const { businessDate } = getZonedClock(restaurant.timezone, now);
    const todayOrderCount = await tx.order.count({
      where: { restaurant_id: restaurantId, business_date: businessDate },
    });
    const orderNumber = `#${101 + todayOrderCount}`;

    let orderStatus: OrderStatus;
    let tableSessionId: string | null = null;
    let roundNumber: number | null = null;
    let pickupToken: string | null = null;
    let guestSessionToken: string | undefined;
    let expiresAt: Date | null = null;
    let undoDeadlineAt: Date | null = null;
    let emitEvent: 'APPROVAL' | 'KDS' | null = null;

    if (input.order_type === SharedOrderType.DINE_IN) {
      if (actorStaff && staffTargetSessionId) {
        // Waiter verbal order: skips human approval gate straight to Kitchen
        const maxRoundAgg = await tx.order.aggregate({
          where: { table_session_id: staffTargetSessionId },
          _max: { round_number: true },
        });
        tableSessionId = staffTargetSessionId;
        roundNumber = (maxRoundAgg._max.round_number ?? 0) + 1;
        orderStatus = OrderStatus.SENT_TO_KITCHEN;
        emitEvent = 'KDS';
      } else {
        // Guest QR flow — serialize on table row to avoid duplicate Round 1 sessions
        await tx.$queryRaw`
          SELECT id FROM tables WHERE id = ${resolvedTable!.id} FOR UPDATE
        `;

        const activeLinks = await tx.tableSessionTable.findMany({
          where: {
            table_id: resolvedTable!.id,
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
              include: { participants: true },
            },
          },
          orderBy: { table_session: { opened_at: 'asc' } },
        });

        const targetSession =
          input.table_session_id
            ? activeLinks.find((l) => l.table_session_id === input.table_session_id)
                ?.table_session
            : activeLinks[0]?.table_session;

        if (!targetSession || input.start_separate_bill) {
          // Check unapproved order rate limit per device
          const unapprovedCount = await tx.order.count({
            where: {
              restaurant_id: restaurantId,
              placed_by_device_token: deviceToken!,
              status: OrderStatus.WAITING_CONFIRMATION,
            },
          });
          if (unapprovedCount >= MAX_UNAPPROVED_ORDERS_PER_DEVICE) {
            throw new AppError(
              429,
              'UNAPPROVED_LIMIT_REACHED',
              'You already have pending orders waiting for staff confirmation.'
            );
          }

          const newSession = await tx.tableSession.create({
            data: {
              restaurant_id: restaurantId,
              primary_table_id: resolvedTable!.id,
              session_label: input.start_separate_bill
                ? `Separate Tab #${activeLinks.length + 1}`
                : 'Main Tab',
              status: TableSessionStatus.PENDING_OPEN,
              opened_by_device_token: deviceToken!,
              tables: { create: { table_id: resolvedTable!.id } },
              participants: {
                create: {
                  device_token: deviceToken!,
                  guest_name: input.guest_name ?? null,
                  is_host: true,
                },
              },
            },
          });

          tableSessionId = newSession.id;
          roundNumber = 1;
          orderStatus = OrderStatus.WAITING_CONFIRMATION;
          undoDeadlineAt = new Date(now.getTime() + UNDO_WINDOW_MS);
          emitEvent = 'APPROVAL';
        } else {
          if (targetSession.status === TableSessionStatus.PAYMENT_IN_PROGRESS) {
            throw new AppError(
              409,
              ApiErrorCode.TABLE_PAYMENT_LOCKED,
              'Payment is currently in progress for this table.'
            );
          }

          if (targetSession.status === TableSessionStatus.PENDING_OPEN) {
            if (targetSession.opened_by_device_token !== deviceToken) {
              throw new AppError(
                409,
                'SESSION_PENDING_APPROVAL',
                'This table is waiting for staff confirmation on its first order.'
              );
            }
            const unapprovedCount = await tx.order.count({
              where: {
                restaurant_id: restaurantId,
                placed_by_device_token: deviceToken!,
                status: OrderStatus.WAITING_CONFIRMATION,
              },
            });
            if (unapprovedCount >= MAX_UNAPPROVED_ORDERS_PER_DEVICE) {
              throw new AppError(
                429,
                'UNAPPROVED_LIMIT_REACHED',
                'You already have pending orders waiting for staff confirmation.'
              );
            }
            tableSessionId = targetSession.id;
            const maxRoundAgg = await tx.order.aggregate({
              where: { table_session_id: targetSession.id },
              _max: { round_number: true },
            });
            roundNumber = (maxRoundAgg._max.round_number ?? 0) + 1;
            orderStatus = OrderStatus.WAITING_CONFIRMATION;
            undoDeadlineAt = new Date(now.getTime() + UNDO_WINDOW_MS);
            emitEvent = 'APPROVAL';
          } else {
            // TableSession is OPEN — verify participant or 4-digit join_code
            const alreadyParticipant = targetSession.participants.some(
              (p) => p.device_token === deviceToken
            );

            if (!alreadyParticipant) {
              if (!input.join_code || !targetSession.join_code_hash) {
                throw new AppError(
                  403,
                  ApiErrorCode.INVALID_JOIN_CODE,
                  'Please enter the 4-digit table Join Code to order on this table.'
                );
              }
              const joinLockoutKey = `join:${resolvedTable!.id}:${deviceToken}`;
              pinAttemptGuard.assertAllowed(joinLockoutKey);
              const validCode = await bcrypt.compare(
                input.join_code,
                targetSession.join_code_hash
              );
              if (!validCode) {
                pinAttemptGuard.recordFailure(joinLockoutKey);
                throw new AppError(
                  403,
                  ApiErrorCode.INVALID_JOIN_CODE,
                  'Incorrect 4-digit table Join Code.'
                );
              }
              pinAttemptGuard.reset(joinLockoutKey);
              await tx.tableSessionParticipant.create({
                data: {
                  table_session_id: targetSession.id,
                  device_token: deviceToken!,
                  guest_name: input.guest_name ?? null,
                  is_host: false,
                },
              });
            }

            if (
              restaurant.max_unpaid_tab_minor > 0 &&
              targetSession.final_total_minor + orderGrandTotalMinor >
                restaurant.max_unpaid_tab_minor
            ) {
              throw new AppError(
                409,
                ApiErrorCode.UNPAID_TAB_LIMIT_EXCEEDED,
                'Unpaid table tab limit reached. Please ask a staff member or settle your current bill.'
              );
            }

            tableSessionId = targetSession.id;
            const maxRoundAgg = await tx.order.aggregate({
              where: { table_session_id: targetSession.id },
              _max: { round_number: true },
            });
            roundNumber = (maxRoundAgg._max.round_number ?? 0) + 1;

            if (restaurant.auto_approve_followup_rounds) {
              orderStatus = OrderStatus.SENT_TO_KITCHEN;
              undoDeadlineAt = new Date(now.getTime() + UNDO_WINDOW_MS);
              emitEvent = 'KDS';
            } else {
              orderStatus = OrderStatus.WAITING_CONFIRMATION;
              undoDeadlineAt = new Date(now.getTime() + UNDO_WINDOW_MS);
              emitEvent = 'APPROVAL';
            }
          }
        }

        guestSessionToken = signGuestSessionToken({
          deviceToken: deviceToken!,
          restaurantId,
          tableSessionId: tableSessionId!,
        });
      }
    } else {
      // TAKEAWAY (restaurant row already locked above for daily token uniqueness)
      const todayTakeawayCount = await tx.order.count({
        where: {
          restaurant_id: restaurantId,
          business_date: businessDate,
          order_type: OrderType.TAKEAWAY,
        },
      });
      pickupToken = `T-${101 + todayTakeawayCount}`;
      expiresAt = new Date(now.getTime() + COUNTER_TAKEAWAY_EXPIRY_MS);
      orderStatus =
        input.payment_choice === 'ONLINE'
          ? OrderStatus.AWAITING_PAYMENT
          : OrderStatus.AWAITING_COUNTER_PAYMENT;
      emitEvent =
        orderStatus === OrderStatus.AWAITING_COUNTER_PAYMENT ? 'APPROVAL' : null;
    }

    // 6. Deduct countable stock immediately ONLY if going straight to Kitchen
    if (orderStatus === OrderStatus.SENT_TO_KITCHEN) {
      stockChanges = await deductCountableStockInTx(
        tx,
        restaurantId,
        preparedItems.map((i) => ({
          menuItemId: i.menu_item_id,
          quantity: i.quantity,
        }))
      );
    }

    // 7. Create Order & Snapshots
    const order = await tx.order.create({
      data: {
        restaurant_id: restaurantId,
        business_date: businessDate,
        order_number: orderNumber,
        order_type: input.order_type as OrderType,
        table_session_id: tableSessionId,
        round_number: roundNumber,
        pickup_token: pickupToken,
        customer_name: input.customer_name ?? input.guest_name ?? null,
        customer_phone: input.customer_phone ?? null,
        placed_by_device_token: deviceToken,
        entered_by_staff_id: actorStaff?.id ?? null,
        approved_by_staff_id:
          orderStatus === OrderStatus.SENT_TO_KITCHEN
            ? (actorStaff?.id ?? null)
            : null,
        attempt_id: input.attempt_id,
        status: orderStatus,
        subtotal_minor: orderSubtotalMinor,
        tax_total_minor: orderTaxMinor,
        grand_total_minor: orderGrandTotalMinor,
        undo_deadline_at: undoDeadlineAt,
        expires_at: expiresAt,
        sent_to_kitchen_at:
          orderStatus === OrderStatus.SENT_TO_KITCHEN ? now : null,
        items: {
          create: preparedItems.map((item) => ({
            menu_item_id: item.menu_item_id,
            menu_group_id: item.menu_group_id,
            item_name_snapshot: item.item_name_snapshot,
            unit_price_snapshot_minor: item.unit_price_snapshot_minor,
            tax_rate_bps_snapshot: item.tax_rate_bps_snapshot,
            tax_slab_name_snapshot: item.tax_slab_name_snapshot,
            quantity: item.quantity,
            cooking_note: item.cooking_note,
            kitchen_status: OrderItemKitchenStatus.QUEUED,
            line_total_minor: item.line_total_minor,
            modifiers: {
              create: item.modifiers,
            },
          })),
        },
      },
      include: {
        items: { include: { modifiers: true } },
      },
    });

    let gatewayOrder: {
      payment_id: string;
      gateway_order_id: string;
      amount_minor: number;
      currency_code: string;
    } | null = null;

    if (
      order.order_type === OrderType.TAKEAWAY &&
      order.status === OrderStatus.AWAITING_PAYMENT
    ) {
      const gwOrderId = `order_test_${crypto.randomBytes(8).toString('hex')}`;
      const pendingPayment = await tx.payment.create({
        data: {
          restaurant_id: restaurantId,
          takeaway_order_id: order.id,
          method: PaymentMethod.UPI_ONLINE,
          amount_minor: order.grand_total_minor,
          status: PaymentStatus.PENDING,
          gateway_order_id: gwOrderId,
        },
      });
      gatewayOrder = {
        payment_id: pendingPayment.id,
        gateway_order_id: gwOrderId,
        amount_minor: order.grand_total_minor,
        currency_code: restaurant.currency_code,
      };
    }

    if (tableSessionId) {
      await recomputeTableSessionTotals(tx, tableSessionId);
    }

    return {
      order,
      guest_session_token: guestSessionToken,
      gateway_order: gatewayOrder,
      idempotent_replay: false,
      emitEvent,
    };
  });

  if (!txResult.idempotent_replay) {
    broadcastStockChanges(txResult.order.restaurant_id, stockChanges);

    if (txResult.emitEvent === 'APPROVAL') {
      realtimeBus.publish('order:approval_needed', {
        restaurantId: txResult.order.restaurant_id,
        orderId: txResult.order.id,
        tableSessionId: txResult.order.table_session_id,
      });
    } else if (txResult.emitEvent === 'KDS') {
      realtimeBus.publish('kds:ticket_created', {
        restaurantId: txResult.order.restaurant_id,
        orderId: txResult.order.id,
        orderType: txResult.order.order_type,
      });
    }

    if (txResult.order.table_session_id) {
      realtimeBus.publish('session:updated', {
        restaurantId: txResult.order.restaurant_id,
        tableSessionId: txResult.order.table_session_id,
      });
    }
  }

  return {
    order: txResult.order,
    ...(txResult.guest_session_token
      ? { guest_session_token: txResult.guest_session_token }
      : {}),
    ...(txResult.gateway_order
      ? { gateway_order: txResult.gateway_order }
      : {}),
  };
}

export async function approveWaitingOrder(
  restaurantId: string,
  staffId: string,
  orderId: string
) {
  let stockChanges: Array<{
    menuItemId: string;
    isInStock: boolean;
    stockCount: number | null;
  }> = [];

  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, restaurant_id: restaurantId },
      include: { items: true, table_session: true },
    });

    if (!order) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Order not found.');
    }

    if (order.status !== OrderStatus.WAITING_CONFIRMATION) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        `Order cannot be approved from status ${order.status}.`
      );
    }

    stockChanges = await deductCountableStockInTx(
      tx,
      restaurantId,
      order.items.map((i) => ({ menuItemId: i.menu_item_id, quantity: i.quantity }))
    );

    let joinCodePlain: string | null = null;
    if (
      order.table_session &&
      order.table_session.status === TableSessionStatus.PENDING_OPEN
    ) {
      joinCodePlain = generateFourDigitJoinCode();
      const joinCodeHash = await bcrypt.hash(joinCodePlain, 10);

      await tx.tableSession.update({
        where: { id: order.table_session.id },
        data: {
          status: TableSessionStatus.OPEN,
          join_code_plain: joinCodePlain,
          join_code_hash: joinCodeHash,
          approved_by_staff_id: staffId,
        },
      });
    }

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.SENT_TO_KITCHEN,
        approved_by_staff_id: staffId,
        sent_to_kitchen_at: new Date(),
      },
      include: { items: { include: { modifiers: true } } },
    });

    return { order: updatedOrder, joinCodePlain };
  });

  broadcastStockChanges(restaurantId, stockChanges);
  realtimeBus.publish('kds:ticket_created', {
    restaurantId,
    orderId: result.order.id,
    orderType: result.order.order_type,
  });

  if (result.order.table_session_id) {
    realtimeBus.publish('session:updated', {
      restaurantId,
      tableSessionId: result.order.table_session_id,
    });
  }

  return result;
}

export async function rejectWaitingOrder(
  restaurantId: string,
  staffId: string,
  orderId: string,
  options: { reason?: string; block_device?: boolean }
) {
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, restaurant_id: restaurantId },
      include: { table_session: true },
    });

    if (!order) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Order not found.');
    }

    if (order.status !== OrderStatus.WAITING_CONFIRMATION) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        `Order cannot be rejected from status ${order.status}.`
      );
    }

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.REJECTED,
        cancel_reason: options.reason ?? 'Rejected by staff (Empty/Prank)',
        cancelled_by_actor: 'STAFF',
      },
    });

    if (options.block_device && order.placed_by_device_token) {
      await tx.blockedDevice.create({
        data: {
          restaurant_id: restaurantId,
          device_token: order.placed_by_device_token,
          reason: options.reason ?? 'Prank order rejected by staff',
          blocked_by_staff_id: staffId,
          blocked_until: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
    }

    if (order.table_session_id) {
      const remainingOrders = await tx.order.count({
        where: {
          table_session_id: order.table_session_id,
          status: { notIn: [OrderStatus.REJECTED, OrderStatus.CANCELLED] },
        },
      });

      if (
        remainingOrders === 0 &&
        order.table_session?.status === TableSessionStatus.PENDING_OPEN
      ) {
        await tx.tableSession.update({
          where: { id: order.table_session_id },
          data: {
            status: TableSessionStatus.REJECTED_CLOSED,
            closed_at: new Date(),
          },
        });
      }

      await recomputeTableSessionTotals(tx, order.table_session_id);
    }

    return updatedOrder;
  });

  if (result.table_session_id) {
    realtimeBus.publish('session:updated', {
      restaurantId,
      tableSessionId: result.table_session_id,
    });
  }

  return { order: result };
}

export async function confirmTakeawayCounterPayment(
  restaurantId: string,
  staffId: string,
  orderId: string,
  method: PaymentMethod = PaymentMethod.CASH
) {
  let stockChanges: Array<{
    menuItemId: string;
    isInStock: boolean;
    stockCount: number | null;
  }> = [];

  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, restaurant_id: restaurantId },
      include: {
        items: true,
        restaurant: {
          include: {
            tax_slabs: { where: { is_active: true }, include: { components: true } },
          },
        },
      },
    });

    if (!order) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Takeaway order not found.');
    }

    if (
      order.order_type !== OrderType.TAKEAWAY ||
      order.status !== OrderStatus.AWAITING_COUNTER_PAYMENT
    ) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        'Order is not awaiting takeaway counter payment.'
      );
    }

    stockChanges = await deductCountableStockInTx(
      tx,
      restaurantId,
      order.items.map((i) => ({ menuItemId: i.menu_item_id, quantity: i.quantity }))
    );

    const taxCalc = computeGroupedTaxBreakdown(
      order.items,
      order.restaurant.tax_slabs,
      order.restaurant.tax_inclusive_pricing
    );

    const invoiceNumber = await nextSequentialDocumentNumber(
      tx,
      restaurantId,
      order.restaurant.fy_start_month,
      InvoiceDocType.INVOICE
    );

    const invoice = await tx.invoice.create({
      data: {
        restaurant_id: restaurantId,
        invoice_number: invoiceNumber,
        takeaway_order_id: order.id,
        subtotal_minor: taxCalc.subtotalExclTaxMinor,
        discount_minor: 0,
        tax_breakdown_json:
          taxCalc.taxBreakdown as unknown as Prisma.InputJsonValue,
        grand_total_minor: order.grand_total_minor,
        issued_by_staff_id: staffId,
      },
    });

    await tx.payment.create({
      data: {
        restaurant_id: restaurantId,
        invoice_id: invoice.id,
        takeaway_order_id: order.id,
        method,
        amount_minor: order.grand_total_minor,
        status: PaymentStatus.CAPTURED,
        recorded_by_staff_id: staffId,
        paid_at: new Date(),
      },
    });

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.SENT_TO_KITCHEN,
        approved_by_staff_id: staffId,
        sent_to_kitchen_at: new Date(),
      },
      include: { items: { include: { modifiers: true } } },
    });

    return { order: updatedOrder, invoice };
  });

  broadcastStockChanges(restaurantId, stockChanges);
  realtimeBus.publish('kds:ticket_created', {
    restaurantId,
    orderId: result.order.id,
    orderType: result.order.order_type,
  });

  return result;
}

export async function joinTableSession(input: JoinTableSessionInput) {
  const table = await prisma.restaurantTable.findFirst({
    where: { qr_token: input.table_token, is_active: true },
    include: { floor_zone: { select: { name: true } } },
  });

  if (!table) {
    throw new AppError(
      404,
      ApiErrorCode.NOT_FOUND,
      'Invalid or inactive table QR code.'
    );
  }

  const lockoutKey = `join:${table.id}:${input.device_token}`;
  pinAttemptGuard.assertAllowed(lockoutKey);

  const activeLinks = await prisma.tableSessionTable.findMany({
    where: {
      table_id: table.id,
      table_session: {
        status: {
          in: [TableSessionStatus.OPEN, TableSessionStatus.PAYMENT_IN_PROGRESS],
        },
      },
    },
    include: { table_session: true },
    orderBy: { table_session: { opened_at: 'asc' } },
  });

  const session = input.table_session_id
    ? activeLinks.find((l) => l.table_session_id === input.table_session_id)
        ?.table_session
    : activeLinks[0]?.table_session;

  if (!session || !session.join_code_hash) {
    throw new AppError(
      404,
      ApiErrorCode.NOT_FOUND,
      'No open table session found to join.'
    );
  }

  const validCode = await bcrypt.compare(input.join_code, session.join_code_hash);
  if (!validCode) {
    pinAttemptGuard.recordFailure(lockoutKey);
    throw new AppError(
      403,
      ApiErrorCode.INVALID_JOIN_CODE,
      'Incorrect 4-digit table Join Code.'
    );
  }

  pinAttemptGuard.reset(lockoutKey);

  await prisma.tableSessionParticipant.upsert({
    where: {
      table_session_id_device_token: {
        table_session_id: session.id,
        device_token: input.device_token,
      },
    },
    create: {
      table_session_id: session.id,
      device_token: input.device_token,
      guest_name: input.guest_name ?? null,
      is_host: false,
    },
    update: {
      ...(input.guest_name ? { guest_name: input.guest_name } : {}),
    },
  });

  const guestSessionToken = signGuestSessionToken({
    deviceToken: input.device_token,
    restaurantId: table.restaurant_id,
    tableSessionId: session.id,
  });

  return {
    guest_session_token: guestSessionToken,
    table_session_id: session.id,
    table_name: table.table_name,
    floor_name: table.floor_zone.name,
  };
}

export async function cancelOrderByGuest(
  orderId: string,
  deviceToken: string,
  reason?: string
) {
  let stockChanges: Array<{
    menuItemId: string;
    isInStock: boolean;
    stockCount: number | null;
  }> = [];

  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        table_session: {
          include: { participants: true },
        },
      },
    });

    if (!order) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Order not found.');
    }

    const isOwnerOrParticipant =
      order.placed_by_device_token === deviceToken ||
      Boolean(
        order.table_session?.participants.some(
          (p) => p.device_token === deviceToken
        )
      );

    if (!isOwnerOrParticipant) {
      throw new AppError(
        403,
        ApiErrorCode.FORBIDDEN,
        'You are not authorized to cancel this order.'
      );
    }

    const now = new Date();
    const withinUndoWindow =
      order.undo_deadline_at !== null && now <= order.undo_deadline_at;

    const instantCancelAllowed =
      order.status === OrderStatus.WAITING_CONFIRMATION ||
      order.status === OrderStatus.AWAITING_PAYMENT ||
      order.status === OrderStatus.AWAITING_COUNTER_PAYMENT ||
      (order.status === OrderStatus.SENT_TO_KITCHEN && withinUndoWindow);

    if (instantCancelAllowed) {
      const wasSentToKitchen = order.status === OrderStatus.SENT_TO_KITCHEN;
      if (wasSentToKitchen) {
        stockChanges = await restoreCountableStockInTx(
          tx,
          order.restaurant_id,
          order.items.map((i) => ({
            menuItemId: i.menu_item_id,
            quantity: i.quantity,
          }))
        );
      }

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          cancel_reason: reason ?? 'Cancelled by guest',
          cancelled_by_actor: 'GUEST',
        },
      });

      if (order.table_session_id) {
        const remainingOrders = await tx.order.count({
          where: {
            table_session_id: order.table_session_id,
            status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED] },
          },
        });
        if (
          remainingOrders === 0 &&
          order.table_session?.status === TableSessionStatus.PENDING_OPEN
        ) {
          await tx.tableSession.update({
            where: { id: order.table_session_id },
            data: {
              status: TableSessionStatus.REJECTED_CLOSED,
              closed_at: now,
            },
          });
        }
        await recomputeTableSessionTotals(tx, order.table_session_id);
      }

      return { mode: 'CANCELLED' as const, order: updatedOrder };
    }

    if (
      order.status === OrderStatus.SENT_TO_KITCHEN ||
      order.status === OrderStatus.COOKING
    ) {
      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          cancel_request_status: CancelRequestStatus.PENDING,
          cancel_request_reason: reason ?? 'Requested cancellation by guest',
          cancel_requested_at: now,
        },
      });
      return { mode: 'REQUEST_PENDING' as const, order: updatedOrder };
    }

    throw new AppError(
      409,
      ApiErrorCode.INVALID_STATE_TRANSITION,
      `Order cannot be cancelled once it is ${order.status}.`
    );
  });

  broadcastStockChanges(result.order.restaurant_id, stockChanges);

  if (result.mode === 'REQUEST_PENDING') {
    realtimeBus.publish('order:cancel_requested', {
      restaurantId: result.order.restaurant_id,
      orderId: result.order.id,
      tableSessionId: result.order.table_session_id,
    });
  } else if (result.order.table_session_id) {
    realtimeBus.publish('session:updated', {
      restaurantId: result.order.restaurant_id,
      tableSessionId: result.order.table_session_id,
    });
  }

  return result;
}

export async function resolveGuestCancelRequest(
  restaurantId: string,
  staffId: string,
  managerId: string,
  orderId: string,
  approve: boolean,
  reasonNote?: string
) {
  let stockChanges: Array<{
    menuItemId: string;
    isInStock: boolean;
    stockCount: number | null;
  }> = [];

  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, restaurant_id: restaurantId },
      include: { items: true },
    });

    if (!order) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Order not found.');
    }

    if (order.cancel_request_status !== CancelRequestStatus.PENDING) {
      throw new AppError(
        409,
        ApiErrorCode.INVALID_STATE_TRANSITION,
        'No pending cancellation request exists on this order.'
      );
    }

    if (!approve) {
      return tx.order.update({
        where: { id: order.id },
        data: {
          cancel_request_status: CancelRequestStatus.DECLINED,
          cancel_resolved_by_staff_id: managerId,
        },
      });
    }

    // Restore countable packaged stock if order hadn't reached READY/SERVED yet
    if (order.status === OrderStatus.SENT_TO_KITCHEN) {
      stockChanges = await restoreCountableStockInTx(
        tx,
        restaurantId,
        order.items.map((i) => ({
          menuItemId: i.menu_item_id,
          quantity: i.quantity,
        }))
      );
    }

    const cancelledOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.CANCELLED,
        cancel_request_status: CancelRequestStatus.APPROVED,
        cancel_resolved_by_staff_id: managerId,
        cancel_reason:
          reasonNote ?? order.cancel_request_reason ?? 'Approved cancellation',
        cancelled_by_actor: 'MANAGER',
      },
    });

    await tx.auditLog.create({
      data: {
        restaurant_id: restaurantId,
        actor_type: AuditActorType.STAFF,
        actor_staff_id: staffId,
        approver_manager_id: managerId,
        entity_type: AuditEntityType.ORDER,
        entity_id: order.id,
        action_type: AuditActionType.ORDER_CANCEL,
        reason_code: AuditReasonCode.OTHER,
        reason_note:
          reasonNote ?? order.cancel_request_reason ?? 'Approved cooking cancel',
        monetary_impact_minor: order.grand_total_minor,
      },
    });

    if (order.table_session_id) {
      await recomputeTableSessionTotals(tx, order.table_session_id);
    }

    return cancelledOrder;
  });

  broadcastStockChanges(restaurantId, stockChanges);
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
