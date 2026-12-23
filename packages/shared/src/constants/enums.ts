export const Role = {
  OWNER: 'OWNER',
  MANAGER: 'MANAGER',
  WAITER_CASHIER: 'WAITER_CASHIER',
  KITCHEN: 'KITCHEN',
  // Stage 6 & multi-branch reserved hooks
  RIDER: 'RIDER',
  REGIONAL_MANAGER: 'REGIONAL_MANAGER',
  HQ_SPECIALIST: 'HQ_SPECIALIST',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const DeviceType = {
  COUNTER_TABLET: 'COUNTER_TABLET',
  KDS_SCREEN: 'KDS_SCREEN',
} as const;
export type DeviceType = (typeof DeviceType)[keyof typeof DeviceType];

export const DietaryType = {
  VEG: 'VEG',
  NON_VEG: 'NON_VEG',
  EGG: 'EGG',
  VEGAN: 'VEGAN',
  JAIN: 'JAIN',
} as const;
export type DietaryType = (typeof DietaryType)[keyof typeof DietaryType];

export const StockMode = {
  MANUAL_TOGGLE: 'MANUAL_TOGGLE',
  COUNTABLE: 'COUNTABLE',
} as const;
export type StockMode = (typeof StockMode)[keyof typeof StockMode];

export const ModifierGroupType = {
  VARIANT_SIZE: 'VARIANT_SIZE',
  ADD_ON: 'ADD_ON',
} as const;
export type ModifierGroupType = (typeof ModifierGroupType)[keyof typeof ModifierGroupType];

export const TableSessionStatus = {
  PENDING_OPEN: 'PENDING_OPEN',
  OPEN: 'OPEN',
  PAYMENT_IN_PROGRESS: 'PAYMENT_IN_PROGRESS',
  PAID_CLOSED: 'PAID_CLOSED',
  REJECTED_CLOSED: 'REJECTED_CLOSED',
  WRITE_OFF_CLOSED: 'WRITE_OFF_CLOSED',
} as const;
export type TableSessionStatus = (typeof TableSessionStatus)[keyof typeof TableSessionStatus];

export const ACTIVE_TABLE_SESSION_STATUSES: readonly TableSessionStatus[] = [
  TableSessionStatus.PENDING_OPEN,
  TableSessionStatus.OPEN,
  TableSessionStatus.PAYMENT_IN_PROGRESS,
];

export const OrderType = {
  DINE_IN: 'DINE_IN',
  TAKEAWAY: 'TAKEAWAY',
  DELIVERY: 'DELIVERY',
} as const;
export type OrderType = (typeof OrderType)[keyof typeof OrderType];

export const OrderStatus = {
  AWAITING_PAYMENT: 'AWAITING_PAYMENT',
  AWAITING_COUNTER_PAYMENT: 'AWAITING_COUNTER_PAYMENT',
  WAITING_CONFIRMATION: 'WAITING_CONFIRMATION',
  SENT_TO_KITCHEN: 'SENT_TO_KITCHEN',
  COOKING: 'COOKING',
  READY: 'READY',
  SERVED_OR_PICKED_UP: 'SERVED_OR_PICKED_UP',
  CANCELLED: 'CANCELLED',
  REJECTED: 'REJECTED',
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export const OrderItemKitchenStatus = {
  QUEUED: 'QUEUED',
  COOKING: 'COOKING',
  READY: 'READY',
  SERVED: 'SERVED',
  VOIDED: 'VOIDED',
} as const;
export type OrderItemKitchenStatus =
  (typeof OrderItemKitchenStatus)[keyof typeof OrderItemKitchenStatus];

export const CancelRequestStatus = {
  NONE: 'NONE',
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  DECLINED: 'DECLINED',
} as const;
export type CancelRequestStatus =
  (typeof CancelRequestStatus)[keyof typeof CancelRequestStatus];

export const ServiceRequestType = {
  CALL_WAITER: 'CALL_WAITER',
  WATER_CUTLERY: 'WATER_CUTLERY',
  BRING_BILL: 'BRING_BILL',
} as const;
export type ServiceRequestType =
  (typeof ServiceRequestType)[keyof typeof ServiceRequestType];

export const ServiceRequestStatus = {
  PENDING: 'PENDING',
  ATTENDED: 'ATTENDED',
} as const;
export type ServiceRequestStatus =
  (typeof ServiceRequestStatus)[keyof typeof ServiceRequestStatus];

export const PaymentMethod = {
  CASH: 'CASH',
  UPI_ONLINE: 'UPI_ONLINE',
  CARD_ONLINE: 'CARD_ONLINE',
  CARD_POS_MACHINE: 'CARD_POS_MACHINE',
  UPI_COUNTER_QR: 'UPI_COUNTER_QR',
} as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const PaymentStatus = {
  PENDING: 'PENDING',
  CAPTURED: 'CAPTURED',
  FAILED: 'FAILED',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const DiscountType = {
  NONE: 'NONE',
  FLAT: 'FLAT',
  PERCENT: 'PERCENT',
} as const;
export type DiscountType = (typeof DiscountType)[keyof typeof DiscountType];

export const RefundMethod = {
  CASH: 'CASH',
  GATEWAY_REVERSAL: 'GATEWAY_REVERSAL',
} as const;
export type RefundMethod = (typeof RefundMethod)[keyof typeof RefundMethod];

export const InvoiceDocType = {
  INVOICE: 'INVOICE',
  CREDIT_NOTE: 'CREDIT_NOTE',
} as const;
export type InvoiceDocType = (typeof InvoiceDocType)[keyof typeof InvoiceDocType];

export const AttendanceStatus = {
  PRESENT: 'PRESENT',
  LATE: 'LATE',
  ABSENT: 'ABSENT',
  ON_LEAVE: 'ON_LEAVE',
  MISSED_CLOCK_OUT: 'MISSED_CLOCK_OUT',
} as const;
export type AttendanceStatus = (typeof AttendanceStatus)[keyof typeof AttendanceStatus];

export const CashDrawerShiftStatus = {
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
} as const;
export type CashDrawerShiftStatus =
  (typeof CashDrawerShiftStatus)[keyof typeof CashDrawerShiftStatus];

export const CashDrawerMovementType = {
  PAY_IN: 'PAY_IN',
  PETTY_CASH_PAY_OUT: 'PETTY_CASH_PAY_OUT',
} as const;
export type CashDrawerMovementType =
  (typeof CashDrawerMovementType)[keyof typeof CashDrawerMovementType];

export const AuditActorType = {
  STAFF: 'STAFF',
  GUEST: 'GUEST',
  SYSTEM: 'SYSTEM',
} as const;
export type AuditActorType = (typeof AuditActorType)[keyof typeof AuditActorType];

export const AuditEntityType = {
  ORDER: 'ORDER',
  ORDER_ITEM: 'ORDER_ITEM',
  TABLE_SESSION: 'TABLE_SESSION',
  INVOICE: 'INVOICE',
  STAFF: 'STAFF',
  MENU_ITEM: 'MENU_ITEM',
} as const;
export type AuditEntityType = (typeof AuditEntityType)[keyof typeof AuditEntityType];

export const AuditActionType = {
  ORDER_CANCEL: 'ORDER_CANCEL',
  POST_KOT_VOID: 'POST_KOT_VOID',
  DISCOUNT_APPLIED: 'DISCOUNT_APPLIED',
  REFUND_ISSUED: 'REFUND_ISSUED',
  TABLE_WRITE_OFF: 'TABLE_WRITE_OFF',
  PIN_OVERRIDE: 'PIN_OVERRIDE',
} as const;
export type AuditActionType = (typeof AuditActionType)[keyof typeof AuditActionType];

export const AuditReasonCode = {
  SPILLED: 'SPILLED',
  QUALITY_ISSUE: 'QUALITY_ISSUE',
  WRONG_ENTRY: 'WRONG_ENTRY',
  CUSTOMER_LEFT: 'CUSTOMER_LEFT',
  VIP_STAFF_DISCOUNT: 'VIP_STAFF_DISCOUNT',
  OUT_OF_STOCK: 'OUT_OF_STOCK',
  OTHER: 'OTHER',
} as const;
export type AuditReasonCode = (typeof AuditReasonCode)[keyof typeof AuditReasonCode];

export const ApiErrorCode = {
  RESTAURANT_CLOSED: 'RESTAURANT_CLOSED',
  RESTAURANT_PAUSED: 'RESTAURANT_PAUSED',
  TABLE_PAYMENT_LOCKED: 'TABLE_PAYMENT_LOCKED',
  INVALID_JOIN_CODE: 'INVALID_JOIN_CODE',
  DEVICE_BLOCKED: 'DEVICE_BLOCKED',
  ITEM_OUT_OF_STOCK: 'ITEM_OUT_OF_STOCK',
  DUPLICATE_ATTEMPT: 'DUPLICATE_ATTEMPT',
  MANAGER_PIN_REQUIRED: 'MANAGER_PIN_REQUIRED',
  PIN_LOCKED_OUT: 'PIN_LOCKED_OUT',
  INVALID_STATE_TRANSITION: 'INVALID_STATE_TRANSITION',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  COOLDOWN_ACTIVE: 'COOLDOWN_ACTIVE',
  UNPAID_TAB_LIMIT_EXCEEDED: 'UNPAID_TAB_LIMIT_EXCEEDED',
} as const;
export type ApiErrorCode = (typeof ApiErrorCode)[keyof typeof ApiErrorCode];
