import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { errorHandler } from './middleware/error-handler.js';
import { notFoundHandler } from './middleware/not-found.js';
import {
  adminAttendanceRouter,
  attendanceRouter,
} from './modules/attendance/attendance.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import {
  billingRouter,
  publicFeedbackRouter,
  staffAuditRouter,
  webhooksRouter,
} from './modules/billing/billing.routes.js';
import { cashDrawerRouter } from './modules/cash-drawer/cash-drawer.routes.js';
import { kdsRouter } from './modules/kds/kds.routes.js';
import { adminMediaRouter } from './modules/media/media.routes.js';
import { adminMenuRouter, kdsStockRouter } from './modules/menu/menu.routes.js';
import { ordersRouter, staffOrdersRouter } from './modules/orders/orders.routes.js';
import { publicRouter } from './modules/public/public.routes.js';
import { reportsRouter } from './modules/reports/reports.routes.js';
import { adminRestaurantRouter } from './modules/restaurant/restaurant.routes.js';
import {
  publicTakeawayRouter,
  sessionsRouter,
  staffFloorRouter,
} from './modules/sessions/sessions.routes.js';
import { adminStaffRouter } from './modules/staff/staff.routes.js';
import { adminTablesRouter } from './modules/tables/tables.routes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((o) => o.trim().replace(/\/$/, '')),
      credentials: true,
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Device-Token',
        'X-Override-Token',
        'X-Guest-Token',
      ],
    })
  );

  // Preserve raw body for future Payment Gateway HMAC webhook verification
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  app.get('/api/v1/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({
        ok: true,
        db: 'up',
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        ok: false,
        db: 'down',
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/admin', adminRestaurantRouter);
  app.use('/api/v1/admin', adminTablesRouter);
  app.use('/api/v1/admin', adminAttendanceRouter);
  app.use('/api/v1/admin/staff', adminStaffRouter);
  app.use('/api/v1/admin/media', adminMediaRouter);
  app.use('/api/v1/admin/menu', adminMenuRouter);
  app.use('/api/v1/attendance', attendanceRouter);
  app.use('/api/v1/cash-drawer', cashDrawerRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/kds', kdsStockRouter);
  app.use('/api/v1/kds', kdsRouter);
  app.use('/api/v1/public', publicRouter);
  app.use('/api/v1/public', publicTakeawayRouter);
  app.use('/api/v1/public', publicFeedbackRouter);
  app.use('/api/v1/sessions', sessionsRouter);
  app.use('/api/v1/orders', ordersRouter);
  app.use('/api/v1/staff', staffOrdersRouter);
  app.use('/api/v1/staff', staffFloorRouter);
  app.use('/api/v1/staff', staffAuditRouter);
  app.use('/api/v1/billing', billingRouter);
  app.use('/api/v1/webhooks', webhooksRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
