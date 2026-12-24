import { io, Socket } from 'socket.io-client';

const SOCKET_URL =
  process.env.EXPO_PUBLIC_SOCKET_URL?.replace(/\/$/, '') ||
  'http://localhost:4000';

export interface SocketAuthPayload {
  token?: string;
  takeaway_order_id?: string;
  device_token?: string;
  restaurant_id?: string;
}

export function createRealtimeSocket(authPayload: SocketAuthPayload): Socket {
  return io(SOCKET_URL, {
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnection: true,
    reconnectionDelay: 1500,
    auth: authPayload,
  });
}
