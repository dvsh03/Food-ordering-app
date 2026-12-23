import { OrderStatus, TableSessionStatus } from '../constants/enums.js';

const TABLE_SESSION_TRANSITIONS: Record<TableSessionStatus, readonly TableSessionStatus[]> = {
  [TableSessionStatus.PENDING_OPEN]: [
    TableSessionStatus.OPEN,
    TableSessionStatus.REJECTED_CLOSED,
  ],
  [TableSessionStatus.OPEN]: [
    TableSessionStatus.PAYMENT_IN_PROGRESS,
    TableSessionStatus.WRITE_OFF_CLOSED,
  ],
  [TableSessionStatus.PAYMENT_IN_PROGRESS]: [
    TableSessionStatus.OPEN,
    TableSessionStatus.PAID_CLOSED,
  ],
  [TableSessionStatus.PAID_CLOSED]: [],
  [TableSessionStatus.REJECTED_CLOSED]: [],
  [TableSessionStatus.WRITE_OFF_CLOSED]: [],
};

const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  [OrderStatus.AWAITING_PAYMENT]: [
    OrderStatus.SENT_TO_KITCHEN,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.AWAITING_COUNTER_PAYMENT]: [
    OrderStatus.SENT_TO_KITCHEN,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.WAITING_CONFIRMATION]: [
    OrderStatus.SENT_TO_KITCHEN,
    OrderStatus.REJECTED,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.SENT_TO_KITCHEN]: [
    OrderStatus.COOKING,
    OrderStatus.READY,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.COOKING]: [
    OrderStatus.READY,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.READY]: [
    OrderStatus.SERVED_OR_PICKED_UP,
    OrderStatus.COOKING, // KDS Recall
  ],
  [OrderStatus.SERVED_OR_PICKED_UP]: [
    OrderStatus.COOKING, // KDS Recall
  ],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.REJECTED]: [],
};

export function canTransitionTableSession(
  from: TableSessionStatus,
  to: TableSessionStatus
): boolean {
  return TABLE_SESSION_TRANSITIONS[from].includes(to);
}

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}
