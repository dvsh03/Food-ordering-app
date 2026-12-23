import type { Server as HttpServer } from 'node:http';
import { Role } from '@prisma/client';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import {
  type GuestSessionJwtPayload,
  type StaffJwtPayload,
  verifyJwt,
} from '../utils/auth-tokens.js';
import { realtimeBus } from '../utils/realtime.js';

interface SocketContext {
  kind: 'STAFF' | 'GUEST' | 'PUBLIC';
  restaurantId?: string;
  tableSessionId?: string;
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((o) =>
    o.trim().replace(/\/$/, '')
  );

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  io.use(async (socket: Socket, next) => {
    try {
      const auth = socket.handshake.auth as Record<string, unknown> | undefined;
      const rawToken =
        typeof auth?.token === 'string'
          ? auth.token
          : typeof socket.handshake.headers.authorization === 'string' &&
              socket.handshake.headers.authorization.startsWith('Bearer ')
            ? socket.handshake.headers.authorization.slice('Bearer '.length).trim()
            : null;

      if (rawToken) {
        try {
          const decoded = verifyJwt<StaffJwtPayload | GuestSessionJwtPayload>(
            rawToken
          );

          if (decoded.token_kind === 'GUEST_SESSION') {
            (socket.data as SocketContext) = {
              kind: 'GUEST',
              restaurantId: decoded.restaurant_id,
              tableSessionId: decoded.table_session_id,
            };
            await socket.join(`session:${decoded.table_session_id}`);
            await socket.join(`restaurant:${decoded.restaurant_id}:public`);
            next();
            return;
          }

          if (
            decoded.token_kind === 'STAFF_PORTAL' ||
            decoded.token_kind === 'STAFF_PIN_SESSION'
          ) {
            const staff = await prisma.staffUser.findUnique({
              where: { id: decoded.sub },
              select: {
                id: true,
                restaurant_id: true,
                role: true,
                assigned_station_ids: true,
                is_active: true,
              },
            });

            if (staff && staff.is_active) {
              (socket.data as SocketContext) = {
                kind: 'STAFF',
                restaurantId: staff.restaurant_id,
              };

              if (
                staff.role === Role.OWNER ||
                staff.role === Role.MANAGER ||
                staff.role === Role.WAITER_CASHIER
              ) {
                await socket.join(`restaurant:${staff.restaurant_id}:staff`);
              }

              await socket.join(`restaurant:${staff.restaurant_id}:kds`);
              if (Array.isArray(staff.assigned_station_ids)) {
                for (const stationId of staff.assigned_station_ids) {
                  if (typeof stationId === 'string') {
                    await socket.join(
                      `restaurant:${staff.restaurant_id}:kds:${stationId}`
                    );
                  }
                }
              }

              next();
              return;
            }
          }
        } catch {
          // Fall through to check takeaway / public menu listener
        }
      }

      // Allow unauthenticated public menu or verified takeaway order tracker rooms
      const takeawayOrderId =
        typeof auth?.takeaway_order_id === 'string'
          ? auth.takeaway_order_id
          : null;
      const deviceToken =
        typeof auth?.device_token === 'string' ? auth.device_token : null;
      const restaurantId =
        typeof auth?.restaurant_id === 'string' ? auth.restaurant_id : null;

      if (takeawayOrderId && deviceToken) {
        const order = await prisma.order.findFirst({
          where: {
            id: takeawayOrderId,
            placed_by_device_token: deviceToken,
          },
          select: { id: true, restaurant_id: true },
        });
        if (order) {
          (socket.data as SocketContext) = {
            kind: 'PUBLIC',
            restaurantId: order.restaurant_id,
          };
          await socket.join(`order:${order.id}`);
          await socket.join(`restaurant:${order.restaurant_id}:public`);
          next();
          return;
        }
      }

      if (restaurantId) {
        (socket.data as SocketContext) = {
          kind: 'PUBLIC',
          restaurantId,
        };
        await socket.join(`restaurant:${restaurantId}:public`);
        next();
        return;
      }

      next(new Error('Unauthorized socket connection'));
    } catch (err) {
      next(err instanceof Error ? err : new Error('Socket auth failed'));
    }
  });

  // Wire realtimeBus events to Socket.io rooms
  realtimeBus.on('order:approval_needed', (payload) => {
    io.to(`restaurant:${payload.restaurantId}:staff`).emit(
      'order:approval_needed',
      payload
    );
  });

  realtimeBus.on('order:cancel_requested', (payload) => {
    io.to(`restaurant:${payload.restaurantId}:staff`).emit(
      'order:cancel_requested',
      payload
    );
  });

  realtimeBus.on('table:service_alert', (payload) => {
    io.to(`restaurant:${payload.restaurantId}:staff`).emit(
      'table:service_alert',
      payload
    );
  });

  realtimeBus.on('kds:ticket_created', (payload) => {
    io.to(`restaurant:${payload.restaurantId}:kds`).emit(
      'kds:ticket_created',
      payload
    );
    io.to(`restaurant:${payload.restaurantId}:staff`).emit(
      'kds:ticket_created',
      payload
    );
  });

  realtimeBus.on('kds:item_updated', (payload) => {
    io.to(`restaurant:${payload.restaurantId}:kds`).emit(
      'kds:item_updated',
      payload
    );
    io.to(`restaurant:${payload.restaurantId}:staff`).emit(
      'kds:item_updated',
      payload
    );
    if (payload.tableSessionId) {
      io.to(`session:${payload.tableSessionId}`).emit(
        'kds:item_updated',
        payload
      );
    }
    io.to(`order:${payload.orderId}`).emit('kds:item_updated', payload);
  });

  realtimeBus.on('session:updated', (payload) => {
    io.to(`restaurant:${payload.restaurantId}:staff`).emit(
      'session:updated',
      payload
    );
    io.to(`session:${payload.tableSessionId}`).emit('session:updated', payload);
  });

  realtimeBus.on('session:closed', (payload) => {
    io.to(`restaurant:${payload.restaurantId}:staff`).emit(
      'session:closed',
      payload
    );
    io.to(`session:${payload.tableSessionId}`).emit('session:closed', payload);
  });

  realtimeBus.on('menu:stock_changed', (payload) => {
    io.to(`restaurant:${payload.restaurantId}:public`).emit(
      'menu:stock_changed',
      payload
    );
    io.to(`restaurant:${payload.restaurantId}:staff`).emit(
      'menu:stock_changed',
      payload
    );
    io.to(`restaurant:${payload.restaurantId}:kds`).emit(
      'menu:stock_changed',
      payload
    );
  });

  return io;
}
