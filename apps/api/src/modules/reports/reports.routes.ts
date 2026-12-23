import { OrderType, PaymentMethod } from '@prisma/client';
import { Router } from 'express';
import { requireManager } from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import {
  buildCsv,
  getAuditVoidsReport,
  getDailyClosingReport,
  getMenuPerformanceReport,
  getOrderHistoryReport,
  getSalesReport,
  getTaxInvoicesReport,
} from './reports.service.js';

export const reportsRouter = Router();
reportsRouter.use(requireManager);

reportsRouter.get(
  '/daily-closing',
  asyncHandler(async (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const data = await getDailyClosingReport(req.staff!.restaurant_id, date);
    res.status(200).json(data);
  })
);

reportsRouter.get(
  '/sales',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const data = await getSalesReport(req.staff!.restaurant_id, from, to);
    res.status(200).json(data);
  })
);

reportsRouter.get(
  '/menu',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const format = req.query.format;
    const data = await getMenuPerformanceReport(
      req.staff!.restaurant_id,
      from,
      to
    );

    if (format === 'csv') {
      const csv = buildCsv(
        [
          'Item Name',
          'Category',
          'Dietary Type',
          'Quantity Sold',
          'Gross Revenue (Minor)',
          'Revenue Share %',
        ],
        data.items.map((item) => [
          item.name,
          item.category_name,
          item.dietary_type,
          item.quantity_sold,
          item.gross_revenue_minor,
          item.revenue_share_percent,
        ])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="menu-performance-${data.from}.csv"`
      );
      res.status(200).send(csv);
      return;
    }

    res.status(200).json(data);
  })
);

reportsRouter.get(
  '/audit-voids',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const format = req.query.format;
    const data = await getAuditVoidsReport(req.staff!.restaurant_id, from, to);

    if (format === 'csv') {
      const csv = buildCsv(
        [
          'Timestamp',
          'Action',
          'Entity',
          'Reason Code',
          'Reason Note',
          'Monetary Impact (Minor)',
          'Actor Staff',
          'Approver Manager',
        ],
        data.logs.map((l) => [
          l.created_at.toISOString(),
          l.action_type,
          l.entity_type,
          l.reason_code,
          l.reason_note,
          l.monetary_impact_minor,
          l.actor_staff?.full_name ?? l.actor_type,
          l.approver_manager?.full_name ?? '',
        ])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="audit-voids-${data.from}.csv"`
      );
      res.status(200).send(csv);
      return;
    }

    res.status(200).json(data);
  })
);

reportsRouter.get(
  '/tax-invoices',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const format = req.query.format;
    const data = await getTaxInvoicesReport(req.staff!.restaurant_id, from, to);

    if (format === 'csv') {
      const csv = buildCsv(
        [
          'Invoice Number',
          'Issued At',
          'Subtotal (Minor)',
          'Discount (Minor)',
          'Grand Total (Minor)',
          'Payments',
        ],
        data.invoices.map((inv) => [
          inv.invoice_number,
          inv.issued_at.toISOString(),
          inv.subtotal_minor,
          inv.discount_minor,
          inv.grand_total_minor,
          inv.payments
            .map((p) => `${p.method}:${p.amount_minor}`)
            .join(' | '),
        ])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="tax-invoices-${data.from}.csv"`
      );
      res.status(200).send(csv);
      return;
    }

    res.status(200).json(data);
  })
);

reportsRouter.get(
  '/history',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const order_type =
      typeof req.query.order_type === 'string' &&
      Object.values(OrderType).includes(req.query.order_type as OrderType)
        ? (req.query.order_type as OrderType)
        : undefined;
    const payment_method =
      typeof req.query.payment_method === 'string' &&
      Object.values(PaymentMethod).includes(
        req.query.payment_method as PaymentMethod
      )
        ? (req.query.payment_method as PaymentMethod)
        : undefined;
    const staff_id =
      typeof req.query.staff_id === 'string' ? req.query.staff_id : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const format = req.query.format;

    const data = await getOrderHistoryReport(req.staff!.restaurant_id, {
      from,
      to,
      order_type,
      payment_method,
      staff_id,
      q,
    });

    if (format === 'csv') {
      const csv = buildCsv(
        [
          'Order #',
          'Type',
          'Status',
          'Customer',
          'Phone',
          'Grand Total (Minor)',
          'Invoice #',
          'Created At',
        ],
        data.orders.map((o) => {
          const invNo =
            o.invoices[0]?.invoice_number ??
            o.table_session?.invoices[0]?.invoice_number ??
            '';
          return [
            o.order_number,
            o.order_type,
            o.status,
            o.customer_name,
            o.customer_phone,
            o.grand_total_minor,
            invNo,
            o.created_at.toISOString(),
          ];
        })
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="order-history-${data.from}.csv"`
      );
      res.status(200).send(csv);
      return;
    }

    res.status(200).json(data);
  })
);
