import crypto from 'node:crypto';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';

const RUN_INTEGRATION = process.env.RUN_INTEGRATION_TESTS === 'true';

describe.skipIf(!RUN_INTEGRATION)(
  'API Security, Idempotency & Concurrency Integration Tests',
  () => {
    let app: ReturnType<typeof import('../../src/app.js').createApp>;
    let prisma: typeof import('../../src/config/prisma.js').prisma;
    let ownerToken = '';
    let waiterToken = '';
    let restaurantId = '';
    let tableQrToken = '';
    let countableItemId = '';
    let regularItemId = '';

    beforeAll(async () => {
      const [{ createApp }, { prisma: prismaClient }] = await Promise.all([
        import('../../src/app.js'),
        import('../../src/config/prisma.js'),
      ]);
      app = createApp();
      prisma = prismaClient;
      const restaurant = await prisma.restaurant.findUniqueOrThrow({
        where: { slug: 'spice-garden-bistro' },
      });
      restaurantId = restaurant.id;

      const loginRes = await request(app)
        .post('/api/v1/auth/owner/login')
        .send({
          email: 'owner@spicegarden.local',
          password: 'Owner@1234',
        });
      expect(loginRes.status).toBe(200);
      ownerToken = loginRes.body.access_token;

      // Register a test counter tablet and switch to a waiter via PIN
      const devRes = await request(app)
        .post('/api/v1/auth/device/register')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ device_name: 'Test Tablet', device_type: 'COUNTER_TABLET' });
      expect(devRes.status).toBe(201);
      const deviceToken = devRes.body.device_token;

      const staffListRes = await request(app)
        .get('/api/v1/auth/device/staff-list')
        .set('X-Device-Token', deviceToken);
      const waiter = staffListRes.body.staff.find(
        (s: { role: string }) => s.role === 'WAITER_CASHIER'
      );

      const pinRes = await request(app)
        .post('/api/v1/auth/staff/pin-switch')
        .set('X-Device-Token', deviceToken)
        .send({ staff_id: waiter.id, pin: '2222' });
      expect(pinRes.status).toBe(200);
      waiterToken = pinRes.body.staff_session_token;

      const table = await prisma.restaurantTable.findFirstOrThrow({
        where: { restaurant_id: restaurantId, is_active: true },
      });
      tableQrToken = table.qr_token;

      const regItem = await prisma.menuItem.findFirstOrThrow({
        where: {
          restaurant_id: restaurantId,
          stock_mode: 'MANUAL_TOGGLE',
          modifier_groups: { none: {} },
        },
      });
      regularItemId = regItem.id;

      const countItem = await prisma.menuItem.findFirstOrThrow({
        where: { restaurant_id: restaurantId, stock_mode: 'COUNTABLE' },
      });
      countableItemId = countItem.id;
    });

    it('TC-05 & TC-06: ignores client-tampered price & deduplicates 5 concurrent attempt_id requests', async () => {
      const attemptId = crypto.randomUUID();
      const deviceToken = `test-dev-${crypto.randomBytes(4).toString('hex')}`;

      const payload = {
        order_type: 'DINE_IN',
        table_token: tableQrToken,
        device_token: deviceToken,
        attempt_id: attemptId,
        // Extra tampered field should be stripped/ignored
        unit_price_minor: 100,
        items: [{ menu_item_id: regularItemId, quantity: 1 }],
      };

      const responses = await Promise.all(
        Array.from({ length: 5 }).map(() =>
          request(app).post('/api/v1/orders').send(payload)
        )
      );

      for (const res of responses) {
        expect(res.status).toBe(201);
      }

      const ordersInDb = await prisma.order.findMany({
        where: { attempt_id: attemptId },
      });
      expect(ordersInDb).toHaveLength(1);
      expect(ordersInDb[0].status).toBe('WAITING_CONFIRMATION');
      expect(ordersInDb[0].grand_total_minor).toBeGreaterThan(100);
    });

    it('TC-13 & RBAC: blocks waiter from admin menu routes and blocks personal devices from attendance clock-in', async () => {
      const adminAttempt = await request(app)
        .post('/api/v1/admin/menu/groups')
        .set('Authorization', `Bearer ${waiterToken}`)
        .send({ name: 'Unauthorized Group' });
      expect(adminAttempt.status).toBe(403);

      const clockInAttempt = await request(app)
        .post('/api/v1/attendance/clock-in')
        .send({ staff_id: 'any', pin: '2222' });
      expect(clockInAttempt.status).toBe(403);
    });

    it('prevents overselling the last countable item under parallel requests', async () => {
      await prisma.menuItem.update({
        where: { id: countableItemId },
        data: { stock_count: 1, is_in_stock: true },
      });

      const mkTakeaway = () =>
        request(app)
          .post('/api/v1/orders')
          .send({
            order_type: 'TAKEAWAY',
            device_token: `dev-${crypto.randomBytes(4).toString('hex')}`,
            attempt_id: crypto.randomUUID(),
            customer_name: 'Race Tester',
            customer_phone: '9876543210',
            payment_choice: 'COUNTER',
            items: [{ menu_item_id: countableItemId, quantity: 1 }],
          });

      const orderA = await mkTakeaway();
      const orderB = await mkTakeaway();
      expect(orderA.status).toBe(201);
      expect(orderB.status).toBe(201);

      const [confirmA, confirmB] = await Promise.all([
        request(app)
          .post(`/api/v1/staff/takeaway/${orderA.body.order.id}/confirm-counter-payment`)
          .set('Authorization', `Bearer ${waiterToken}`)
          .send({ method: 'CASH' }),
        request(app)
          .post(`/api/v1/staff/takeaway/${orderB.body.order.id}/confirm-counter-payment`)
          .set('Authorization', `Bearer ${waiterToken}`)
          .send({ method: 'CASH' }),
      ]);

      const statuses = [confirmA.status, confirmB.status].sort();
      expect(statuses).toEqual([200, 409]);
    });

    it('TC-10: concurrent record-payment calls issue gap-free sequential invoices', async () => {
      const createdOrderIds: string[] = [];
      for (let i = 0; i < 5; i++) {
        const res = await request(app)
          .post('/api/v1/orders')
          .send({
            order_type: 'DINE_IN',
            table_token: tableQrToken,
            start_separate_bill: true,
            device_token: `dev-inv-${i}-${crypto.randomBytes(3).toString('hex')}`,
            attempt_id: crypto.randomUUID(),
            items: [{ menu_item_id: regularItemId, quantity: 1 }],
          });
        expect(res.status).toBe(201);
        createdOrderIds.push(res.body.order.id);
      }

      const sessions: Array<{ id: string; total: number }> = [];
      for (const orderId of createdOrderIds) {
        const approveRes = await request(app)
          .post(`/api/v1/staff/orders/${orderId}/approve`)
          .set('Authorization', `Bearer ${waiterToken}`);
        expect(approveRes.status).toBe(200);
        sessions.push({
          id: approveRes.body.order.table_session_id,
          total: approveRes.body.order.grand_total_minor,
        });
      }

      const payResults = await Promise.all(
        sessions.map((s) =>
          request(app)
            .post(`/api/v1/billing/sessions/${s.id}/record-payment`)
            .set('Authorization', `Bearer ${waiterToken}`)
            .send({ payments: [{ method: 'CASH', amount_minor: s.total }] })
        )
      );

      const numbers = payResults.map((r) => {
        expect(r.status).toBe(200);
        expect(r.body.closed).toBe(true);
        return Number(String(r.body.invoice.invoice_number).split('-').pop());
      });
      numbers.sort((a, b) => a - b);
      for (let i = 1; i < numbers.length; i++) {
        expect(numbers[i]).toBe(numbers[i - 1] + 1);
      }
    });
  }
);
