import { z } from 'zod';
import {
  AuditReasonCode,
  DiscountType,
  OrderType,
  PaymentMethod,
  RefundMethod,
  ServiceRequestType,
} from '../constants/enums.js';

export const orderItemInputSchema = z.object({
  menu_item_id: z.string().min(1),
  quantity: z.number().int().min(1).max(50),
  modifier_option_ids: z.array(z.string().min(1)).default([]),
  cooking_note: z.string().trim().max(120).nullable().optional(),
});

export const createOrderSchema = z
  .object({
    order_type: z.enum([OrderType.DINE_IN, OrderType.TAKEAWAY]),
    restaurant_slug: z.string().trim().min(1).optional(),
    table_token: z.string().trim().min(1).nullable().optional(),
    table_session_id: z.string().min(1).nullable().optional(),
    join_code: z
      .string()
      .regex(/^\d{4}$/, 'Join code must be 4 digits')
      .nullable()
      .optional(),
    start_separate_bill: z.boolean().optional(),
    device_token: z.string().min(6).max(128).optional(),
    attempt_id: z.string().uuid('attempt_id must be a valid UUID'),
    guest_name: z.string().trim().max(60).nullable().optional(),
    customer_name: z.string().trim().min(1).max(80).nullable().optional(),
    customer_phone: z
      .string()
      .trim()
      .min(7)
      .max(20)
      .nullable()
      .optional(),
    payment_choice: z.enum(['ONLINE', 'COUNTER']).optional(),
    items: z.array(orderItemInputSchema).min(1, 'Cart cannot be empty'),
  })
  .superRefine((data, ctx) => {
    if (data.order_type === OrderType.DINE_IN) {
      if (!data.table_token && !data.table_session_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'table_token or table_session_id is required for DINE_IN orders',
          path: ['table_token'],
        });
      }
    }
    if (data.order_type === OrderType.TAKEAWAY) {
      if (!data.customer_name) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'customer_name is required for TAKEAWAY orders',
          path: ['customer_name'],
        });
      }
      if (!data.customer_phone) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'customer_phone is required for TAKEAWAY orders',
          path: ['customer_phone'],
        });
      }
    }
  });

export const joinTableSessionSchema = z.object({
  table_token: z.string().trim().min(1),
  join_code: z.string().regex(/^\d{4}$/, 'Join code must be 4 digits'),
  device_token: z.string().min(6).max(128),
  guest_name: z.string().trim().max(60).nullable().optional(),
  table_session_id: z.string().min(1).optional(),
});

export const createServiceRequestSchema = z.object({
  request_type: z.enum([
    ServiceRequestType.CALL_WAITER,
    ServiceRequestType.WATER_CUTLERY,
    ServiceRequestType.BRING_BILL,
  ]),
});

export const recordPaymentSchema = z.object({
  payments: z
    .array(
      z.object({
        method: z.enum([
          PaymentMethod.CASH,
          PaymentMethod.UPI_ONLINE,
          PaymentMethod.CARD_ONLINE,
          PaymentMethod.CARD_POS_MACHINE,
          PaymentMethod.UPI_COUNTER_QR,
        ]),
        amount_minor: z.number().int().positive(),
      })
    )
    .min(1),
  customer_contact_for_receipt: z.string().trim().max(120).nullable().optional(),
});

export const auditActionReasonSchema = z
  .object({
    reason_code: z.enum([
      AuditReasonCode.SPILLED,
      AuditReasonCode.QUALITY_ISSUE,
      AuditReasonCode.WRONG_ENTRY,
      AuditReasonCode.CUSTOMER_LEFT,
      AuditReasonCode.VIP_STAFF_DISCOUNT,
      AuditReasonCode.OUT_OF_STOCK,
      AuditReasonCode.OTHER,
    ]),
    reason_note: z.string().trim().max(240).nullable().optional(),
  })
  .refine(
    (data) =>
      data.reason_code !== AuditReasonCode.OTHER ||
      Boolean(data.reason_note && data.reason_note.length >= 3),
    {
      message: 'reason_note is required when reason_code is OTHER',
      path: ['reason_note'],
    }
  );

export const applySessionDiscountSchema = z.object({
  discount_type: z.enum([DiscountType.FLAT, DiscountType.PERCENT]),
  discount_value: z.number().int().positive(),
  reason_code: z.enum([
    AuditReasonCode.VIP_STAFF_DISCOUNT,
    AuditReasonCode.QUALITY_ISSUE,
    AuditReasonCode.OTHER,
  ]),
  reason_note: z.string().trim().max(240).nullable().optional(),
});

export const issueRefundSchema = z.object({
  refund_amount_minor: z.number().int().positive(),
  refund_method: z.enum([RefundMethod.CASH, RefundMethod.GATEWAY_REVERSAL]),
  reason: z.string().trim().min(3).max(240),
});

export const invoiceFeedbackSchema = z.object({
  stars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).nullable().optional(),
  customer_contact_for_receipt: z.string().trim().max(120).nullable().optional(),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type JoinTableSessionInput = z.infer<typeof joinTableSessionSchema>;
export type CreateServiceRequestInput = z.infer<typeof createServiceRequestSchema>;
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
export type AuditActionReasonInput = z.infer<typeof auditActionReasonSchema>;
export type ApplySessionDiscountInput = z.infer<typeof applySessionDiscountSchema>;
export type IssueRefundInput = z.infer<typeof issueRefundSchema>;
export type InvoiceFeedbackInput = z.infer<typeof invoiceFeedbackSchema>;
