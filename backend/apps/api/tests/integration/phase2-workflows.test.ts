import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const RUN_INTEGRATION = process.env.RUN_INTEGRATION_TESTS === 'true';

describe.skipIf(!RUN_INTEGRATION)(
  'Phase 2 Full Restaurant Workflows (B03, B10-B31)',
  () => {
    let app: ReturnType<typeof import('../../src/app.js').createApp>;
    let prisma: typeof import('../../src/config/prisma.js').prisma;

    let restaurantId = '';
    let ownerToken = '';
    let waiterToken = '';
    let kitchenToken = '';
    let deviceToken = '';
    let waiterId = '';

    let table1Id = '';
    let table1Qr = '';
    let table2Id = '';
    let table3Id = '';
    let table3Qr = '';

    let hotGroupId = '';
    let barGroupId = '';
    let starterItemId = '';
    let drinkItemId = '';
    let countableCanId = '';

    beforeAll(async () => {
      const [{ createApp }, { prisma: prismaClient }] = await Promise.all([
        import('../../src/app.js'),
        import('../../src/config/prisma.js'),
      ]);
      app = createApp();
      prisma = prismaClient;

      const staleQa = await prisma.restaurant.findMany({
        where: { slug: { startsWith: 'qa-bistro-' } },
        select: { id: true },
      });
      for (const x of staleQa) {
        await prisma.creditNote.deleteMany({ where: { restaurant_id: x.id } }).catch(() => undefined);
        await prisma.payment.deleteMany({ where: { restaurant_id: x.id } }).catch(() => undefined);
        await prisma.invoice.deleteMany({ where: { restaurant_id: x.id } }).catch(() => undefined);
        await prisma.order.deleteMany({ where: { restaurant_id: x.id } }).catch(() => undefined);
        await prisma.restaurant.delete({ where: { id: x.id } }).catch(() => undefined);
      }

      const suffix = crypto.randomBytes(4).toString('hex');
      const ownerEmail = `phase2-${suffix}@example.com`;

      const regRes = await request(app)
        .post('/api/v1/auth/owner/register')
        .send({
          full_name: 'QA Owner',
          email: ownerEmail,
          password: 'Password@123',
          restaurant_name: `QA Bistro ${suffix}`,
          pin: '1111',
        });
      expect(regRes.status).toBe(201);
      ownerToken = regRes.body.access_token;
      restaurantId = regRes.body.restaurant_id;

      // Mark onboarding completed & open 24h all 7 days for deterministic testing
      await request(app)
        .patch('/api/v1/admin/restaurant')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ onboarding_completed: true });

      const slots = [0, 1, 2, 3, 4, 5, 6].map((day) => ({
        day_of_week: day,
        open_time_minutes: 0,
        close_time_minutes: 1439,
        is_closed: false,
      }));
      const hrsRes = await request(app)
        .put('/api/v1/admin/hours')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ slots });
      expect(hrsRes.status).toBe(200);

      // Staff accounts
      const waiterRes = await request(app)
        .post('/api/v1/admin/staff')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          full_name: 'QA Waiter',
          role: 'WAITER_CASHIER',
          pin: '2222',
        });
      expect(waiterRes.status).toBe(201);
      waiterId = waiterRes.body.staff.id;

      const cookRes = await request(app)
        .post('/api/v1/admin/staff')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          full_name: 'QA Chef',
          role: 'KITCHEN',
          pin: '4444',
        });
      expect(cookRes.status).toBe(201);

      // Register Counter Tablet & switch PINs
      const devRes = await request(app)
        .post('/api/v1/auth/device/register')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ device_name: 'QA Counter', device_type: 'COUNTER_TABLET' });
      expect(devRes.status).toBe(201);
      deviceToken = devRes.body.device_token;

      const waiterPin = await request(app)
        .post('/api/v1/auth/staff/pin-switch')
        .set('X-Device-Token', deviceToken)
        .send({ staff_id: waiterId, pin: '2222' });
      expect(waiterPin.status).toBe(200);
      waiterToken = waiterPin.body.staff_session_token;

      const cookPin = await request(app)
        .post('/api/v1/auth/staff/pin-switch')
        .set('X-Device-Token', deviceToken)
        .send({ staff_id: cookRes.body.staff.id, pin: '4444' });
      expect(cookPin.status).toBe(200);
      kitchenToken = cookPin.body.staff_session_token;

      // Floor + 3 Tables
      const floorRes = await request(app)
        .post('/api/v1/admin/floors')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Main Hall', sort_order: 1 });
      const floorId = floorRes.body.floor.id;

      const t1 = await request(app)
        .post('/api/v1/admin/tables')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ floor_zone_id: floorId, table_name: 'T1', seat_capacity: 4 });
      const t2 = await request(app)
        .post('/api/v1/admin/tables')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ floor_zone_id: floorId, table_name: 'T2', seat_capacity: 4 });
      const t3 = await request(app)
        .post('/api/v1/admin/tables')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ floor_zone_id: floorId, table_name: 'T3', seat_capacity: 4 });
      table1Id = t1.body.table.id;
      table1Qr = t1.body.table.qr_token;
      table2Id = t2.body.table.id;
      table3Id = t3.body.table.id;
      table3Qr = t3.body.table.qr_token;

      // Stations, Categories & Items
      const hotGrp = await request(app)
        .post('/api/v1/admin/menu/groups')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Hot Kitchen', sort_order: 1 });
      const barGrp = await request(app)
        .post('/api/v1/admin/menu/groups')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Bar & Drinks', sort_order: 2 });
      hotGroupId = hotGrp.body.group.id;
      barGroupId = barGrp.body.group.id;

      const catHot = await request(app)
        .post('/api/v1/admin/menu/categories')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ group_id: hotGroupId, name: 'Starters', sort_order: 1 });
      const catBar = await request(app)
        .post('/api/v1/admin/menu/categories')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ group_id: barGroupId, name: 'Beverages', sort_order: 2 });

      const itemHot = await request(app)
        .post('/api/v1/admin/menu/items')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          category_id: catHot.body.category.id,
          name: 'Paneer Tikka',
          base_price_minor: 20000,
          dietary_type: 'VEG',
        });
      const itemDrink = await request(app)
        .post('/api/v1/admin/menu/items')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          category_id: catBar.body.category.id,
          name: 'Masala Chai',
          base_price_minor: 5000,
          dietary_type: 'VEG',
        });
      const itemCan = await request(app)
        .post('/api/v1/admin/menu/items')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          category_id: catBar.body.category.id,
          name: 'Coke Can',
          base_price_minor: 6000,
          dietary_type: 'VEGAN',
          stock_mode: 'COUNTABLE',
          stock_count: 1,
        });

      starterItemId = itemHot.body.item.id;
      drinkItemId = itemDrink.body.item.id;
      countableCanId = itemCan.body.item.id;
    });

    afterAll(async () => {
      if (restaurantId) {
        await prisma.creditNote.deleteMany({ where: { restaurant_id: restaurantId } }).catch(() => undefined);
        await prisma.payment.deleteMany({ where: { restaurant_id: restaurantId } }).catch(() => undefined);
        await prisma.invoice.deleteMany({ where: { restaurant_id: restaurantId } }).catch(() => undefined);
        await prisma.order.deleteMany({ where: { restaurant_id: restaurantId } }).catch(() => undefined);
        await prisma.restaurant
          .delete({ where: { id: restaurantId } })
          .catch(() => undefined);
      }
    });

    it('B03 & B10: enforces emergency pause and 24h device blocking on reject', async () => {
      await request(app)
        .patch('/api/v1/admin/restaurant')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ is_paused: true, pause_message: 'Busy right now' });

      const pausedRes = await request(app)
        .post('/api/v1/orders')
        .send({
          order_type: 'DINE_IN',
          table_token: table1Qr,
          device_token: 'spam-device-01',
          attempt_id: crypto.randomUUID(),
          items: [{ menu_item_id: starterItemId, quantity: 1 }],
        });
      expect(pausedRes.status).toBe(409);

      await request(app)
        .patch('/api/v1/admin/restaurant')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ is_paused: false, pause_message: null });

      const spamOrder = await request(app)
        .post('/api/v1/orders')
        .send({
          order_type: 'DINE_IN',
          table_token: table1Qr,
          device_token: 'spam-device-01',
          attempt_id: crypto.randomUUID(),
          items: [{ menu_item_id: starterItemId, quantity: 1 }],
        });
      expect(spamOrder.status).toBe(201);

      const rejRes = await request(app)
        .post(`/api/v1/staff/orders/${spamOrder.body.order.id}/reject`)
        .set('Authorization', `Bearer ${waiterToken}`)
        .send({ reason: 'Table empty prank', block_device: true });
      expect(rejRes.status).toBe(200);

      const blockedRetry = await request(app)
        .post('/api/v1/orders')
        .send({
          order_type: 'DINE_IN',
          table_token: table1Qr,
          device_token: 'spam-device-01',
          attempt_id: crypto.randomUUID(),
          items: [{ menu_item_id: starterItemId, quantity: 1 }],
        });
      expect(blockedRetry.status).toBe(403);
    });

    it('B11-B26: covers Join Code, KDS, Recall, Service Cooldown, Move/Merge, Voids/Discounts/Refunds & Cash Drawer', async () => {
      // Open Cash Drawer with ₹2,000
      const openDrawer = await request(app)
        .post('/api/v1/cash-drawer/open')
        .set('Authorization', `Bearer ${waiterToken}`)
        .send({ opening_float_minor: 200000 });
      expect(openDrawer.status).toBe(201);

      // Phone 1 orders Round 1 on T1 (starter + drink) -> NOT on KDS until approved
      const phone1Order = await request(app)
        .post('/api/v1/orders')
        .send({
          order_type: 'DINE_IN',
          table_token: table1Qr,
          device_token: 'guest-phone-01',
          attempt_id: crypto.randomUUID(),
          guest_name: 'Aarav',
          items: [
            { menu_item_id: starterItemId, quantity: 2 },
            { menu_item_id: drinkItemId, quantity: 1 },
          ],
        });
      expect(phone1Order.status).toBe(201);
      const order1Id = phone1Order.body.order.id;
      const sessionId = phone1Order.body.order.table_session_id;
      const guest1Token = phone1Order.body.guest_session_token;

      const kdsBefore = await request(app)
        .get('/api/v1/kds/tickets')
        .set('Authorization', `Bearer ${kitchenToken}`);
      expect(kdsBefore.body.active_tickets).toHaveLength(0);

      // Approve Round 1
      const approveRes = await request(app)
        .post(`/api/v1/staff/orders/${order1Id}/approve`)
        .set('Authorization', `Bearer ${waiterToken}`);
      expect(approveRes.status).toBe(200);
      const joinCode = approveRes.body.joinCodePlain;
      expect(joinCode).toMatch(/^\d{4}$/);

      // Friend #2 joins via Join Code (wrong fails, right passes)
      const badJoin = await request(app)
        .post('/api/v1/public/sessions/join')
        .send({
          table_token: table1Qr,
          join_code: joinCode === '0000' ? '9999' : '0000',
          device_token: 'guest-phone-02',
        });
      expect(badJoin.status).toBeGreaterThanOrEqual(400);

      const goodJoin = await request(app)
        .post('/api/v1/public/sessions/join')
        .send({
          table_token: table1Qr,
          join_code: joinCode,
          device_token: 'guest-phone-02',
          guest_name: 'Neha',
        });
      expect(goodJoin.status).toBe(200);

      // KDS station filter & status progression + Recall
      const kdsBar = await request(app)
        .get(`/api/v1/kds/tickets?station_id=${barGroupId}`)
        .set('Authorization', `Bearer ${kitchenToken}`);
      expect(kdsBar.body.active_tickets).toHaveLength(1);
      expect(kdsBar.body.active_tickets[0].items).toHaveLength(1);

      const bumpCook = await request(app)
        .patch(`/api/v1/kds/orders/${order1Id}/status`)
        .set('Authorization', `Bearer ${kitchenToken}`)
        .send({ status: 'COOKING' });
      expect(bumpCook.status).toBe(200);

      const bumpReady = await request(app)
        .patch(`/api/v1/kds/orders/${order1Id}/status`)
        .set('Authorization', `Bearer ${kitchenToken}`)
        .send({ status: 'READY' });
      expect(bumpReady.status).toBe(200);

      const bumpServed = await request(app)
        .patch(`/api/v1/kds/orders/${order1Id}/status`)
        .set('Authorization', `Bearer ${kitchenToken}`)
        .send({ status: 'SERVED_OR_PICKED_UP' });
      expect(bumpServed.status).toBe(200);

      const recallRes = await request(app)
        .patch(`/api/v1/kds/orders/${order1Id}/status`)
        .set('Authorization', `Bearer ${kitchenToken}`)
        .send({ status: 'RECALL' });
      expect(recallRes.status).toBe(200);
      expect(recallRes.body.order.status).toBe('COOKING');

      // Service request + 60s cooldown + attend
      const svc1 = await request(app)
        .post(`/api/v1/sessions/${sessionId}/service-request`)
        .set('X-Guest-Token', guest1Token)
        .send({ request_type: 'WATER_CUTLERY' });
      expect(svc1.status).toBe(201);

      const svcCooldown = await request(app)
        .post(`/api/v1/sessions/${sessionId}/service-request`)
        .set('X-Guest-Token', guest1Token)
        .send({ request_type: 'WATER_CUTLERY' });
      expect(svcCooldown.status).toBe(429);

      const svcAttend = await request(app)
        .patch(`/api/v1/staff/service-requests/${svc1.body.service_request.id}/attend`)
        .set('Authorization', `Bearer ${waiterToken}`);
      expect(svcAttend.status).toBe(200);

      // Verbal order + Move T1->T2 + Merge T3
      const verbal = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${waiterToken}`)
        .send({
          order_type: 'DINE_IN',
          table_session_id: sessionId,
          attempt_id: crypto.randomUUID(),
          items: [{ menu_item_id: drinkItemId, quantity: 1 }],
        });
      expect(verbal.status).toBe(201);
      expect(verbal.body.order.status).toBe('SENT_TO_KITCHEN');

      const moveRes = await request(app)
        .post(`/api/v1/staff/sessions/${sessionId}/move`)
        .set('Authorization', `Bearer ${waiterToken}`)
        .send({ target_table_id: table2Id });
      expect(moveRes.status).toBe(200);

      const mergeRes = await request(app)
        .post('/api/v1/staff/sessions/merge')
        .set('Authorization', `Bearer ${waiterToken}`)
        .send({ primary_session_id: sessionId, table_ids: [table3Id] });
      expect(mergeRes.status).toBe(200);

      const t3Public = await request(app).get(`/api/v1/public/table/${table3Qr}`);
      expect(t3Public.body.active_sessions[0].id).toBe(sessionId);

      // B21: Start Payment locks session against Round 3, then cancel-payment unlocks
      const startPay = await request(app)
        .post(`/api/v1/billing/sessions/${sessionId}/start-payment`)
        .set('X-Guest-Token', guest1Token)
        .send({ payment_mode: 'COUNTER' });
      expect(startPay.status).toBe(200);

      const blockedRound = await request(app)
        .post('/api/v1/orders')
        .send({
          order_type: 'DINE_IN',
          table_token: table3Qr,
          table_session_id: sessionId,
          join_code: joinCode,
          device_token: 'guest-phone-02',
          attempt_id: crypto.randomUUID(),
          items: [{ menu_item_id: drinkItemId, quantity: 1 }],
        });
      expect(blockedRound.status).toBe(409);

      await request(app)
        .post(`/api/v1/billing/sessions/${sessionId}/cancel-payment`)
        .set('X-Guest-Token', guest1Token);

      // Manager PIN Override -> Void verbal drink item & Apply ₹20 Discount
      const pinRes = await request(app)
        .post('/api/v1/auth/manager/verify-pin')
        .set('Authorization', `Bearer ${waiterToken}`)
        .send({ pin: '1111' });
      expect(pinRes.status).toBe(200);
      const overrideToken = pinRes.body.override_token;

      const verbalItemId = verbal.body.order.items[0].id;
      const voidRes = await request(app)
        .post(`/api/v1/staff/orders/${verbal.body.order.id}/items/${verbalItemId}/void`)
        .set('Authorization', `Bearer ${waiterToken}`)
        .set('X-Override-Token', overrideToken)
        .send({ reason_code: 'WRONG_ENTRY', reason_note: 'Customer changed mind' });
      expect(voidRes.status).toBe(200);

      const discRes = await request(app)
        .post(`/api/v1/staff/sessions/${sessionId}/discount`)
        .set('Authorization', `Bearer ${waiterToken}`)
        .set('X-Override-Token', overrideToken)
        .send({
          discount_type: 'FLAT',
          discount_value: 2000,
          reason_code: 'VIP_STAFF_DISCOUNT',
        });
      expect(discRes.status).toBe(200);

      const hubAfterDisc = await request(app)
        .get(`/api/v1/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${waiterToken}`);
      const dueMinor = hubAfterDisc.body.session.remaining_balance_minor;
      const cashMinor = 10000;
      const upiMinor = dueMinor - cashMinor;

      const payRes = await request(app)
        .post(`/api/v1/billing/sessions/${sessionId}/record-payment`)
        .set('Authorization', `Bearer ${waiterToken}`)
        .send({
          payments: [
            { method: 'CASH', amount_minor: cashMinor },
            { method: 'UPI_COUNTER_QR', amount_minor: upiMinor },
          ],
        });
      expect(payRes.status).toBe(200);
      expect(payRes.body.closed).toBe(true);
      const invoiceId = payRes.body.invoice.id;

      // Issue ₹30 Cash Refund -> Credit Note CN-...
      const pinRes2 = await request(app)
        .post('/api/v1/auth/manager/verify-pin')
        .set('Authorization', `Bearer ${waiterToken}`)
        .send({ pin: '1111' });
      const refRes = await request(app)
        .post(`/api/v1/billing/invoices/${invoiceId}/refund`)
        .set('Authorization', `Bearer ${waiterToken}`)
        .set('X-Override-Token', pinRes2.body.override_token)
        .send({
          refund_amount_minor: 3000,
          refund_method: 'CASH',
          reason: 'Cold starter partial refund',
        });
      expect(refRes.status).toBe(201);

      // Close Cash Drawer: Expected = 200000 + 10000 - 3000 = 207000
      const closeDrawer = await request(app)
        .post('/api/v1/cash-drawer/close')
        .set('Authorization', `Bearer ${waiterToken}`)
        .send({ actual_counted_cash_minor: 207000 });
      expect(closeDrawer.status).toBe(200);
      expect(closeDrawer.body.summary.expected_cash_minor).toBe(207000);
      expect(closeDrawer.body.shift.variance_minor).toBe(0);
    });

    it('B27 & B29: covers Takeaway Counter Pay, Countable Stock 1->0->1 on pre-cooking Undo & KDS 86', async () => {
      // 1. B27: Takeaway Counter Pay stays AWAITING_COUNTER_PAYMENT until cashier confirms -> fires to KDS
      const tkRes = await request(app)
        .post('/api/v1/orders')
        .send({
          order_type: 'TAKEAWAY',
          restaurant_slug: (
            await prisma.restaurant.findUniqueOrThrow({ where: { id: restaurantId } })
          ).slug,
          device_token: 'tk-guest-01',
          attempt_id: crypto.randomUUID(),
          customer_name: 'Riya',
          customer_phone: '9876543210',
          payment_choice: 'COUNTER',
          items: [{ menu_item_id: drinkItemId, quantity: 1 }],
        });
      expect(tkRes.status).toBe(201);
      expect(tkRes.body.order.status).toBe('AWAITING_COUNTER_PAYMENT');

      const confirmPay = await request(app)
        .post(`/api/v1/staff/takeaway/${tkRes.body.order.id}/confirm-counter-payment`)
        .set('Authorization', `Bearer ${waiterToken}`)
        .send({ method: 'CASH' });
      expect(confirmPay.status).toBe(200);
      expect(confirmPay.body.order.status).toBe('SENT_TO_KITCHEN');

      // 2. B29: Dine-In guest buys last Coke Can (stock_count 1->0) -> approved -> 30s Undo restores stock to 1
      const canOrder = await request(app)
        .post('/api/v1/orders')
        .send({
          order_type: 'DINE_IN',
          table_token: table1Qr,
          start_separate_bill: true,
          device_token: 'guest-can-01',
          attempt_id: crypto.randomUUID(),
          items: [{ menu_item_id: countableCanId, quantity: 1 }],
        });
      expect(canOrder.status).toBe(201);

      const approveCan = await request(app)
        .post(`/api/v1/staff/orders/${canOrder.body.order.id}/approve`)
        .set('Authorization', `Bearer ${waiterToken}`);
      expect(approveCan.status).toBe(200);

      const canSoldOut = await prisma.menuItem.findUniqueOrThrow({
        where: { id: countableCanId },
      });
      expect(canSoldOut.stock_count).toBe(0);
      expect(canSoldOut.is_in_stock).toBe(false);

      // Guest cancels within 30s undo window before KDS marks COOKING -> restores stock_count back to 1
      const undoCan = await request(app)
        .post(`/api/v1/orders/${canOrder.body.order.id}/cancel`)
        .send({ device_token: 'guest-can-01', reason: 'Changed mind' });
      expect(undoCan.status).toBe(200);
      expect(undoCan.body.mode).toBe('CANCELLED');

      const canAfter = await prisma.menuItem.findUniqueOrThrow({
        where: { id: countableCanId },
      });
      expect(canAfter.stock_count).toBe(1);
      expect(canAfter.is_in_stock).toBe(true);

      // 3. B20: KDS marks drink Sold Out -> ordering returns 409 ITEM_OUT_OF_STOCK
      const oosToggle = await request(app)
        .patch(`/api/v1/kds/items/${drinkItemId}/stock`)
        .set('Authorization', `Bearer ${kitchenToken}`)
        .send({ is_in_stock: false });
      expect(oosToggle.status).toBe(200);

      const oosOrder = await request(app)
        .post('/api/v1/orders')
        .send({
          order_type: 'DINE_IN',
          table_token: table1Qr,
          device_token: 'guest-phone-01',
          attempt_id: crypto.randomUUID(),
          items: [{ menu_item_id: drinkItemId, quantity: 1 }],
        });
      expect(oosOrder.status).toBe(409);
    });
  }
);
