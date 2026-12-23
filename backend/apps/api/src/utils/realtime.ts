import { EventEmitter } from 'node:events';

export interface RealtimeEventMap {
  'order:approval_needed': {
    restaurantId: string;
    orderId: string;
    tableSessionId: string | null;
  };
  'kds:ticket_created': {
    restaurantId: string;
    orderId: string;
    orderType: string;
  };
  'kds:item_updated': {
    restaurantId: string;
    orderId: string;
    tableSessionId: string | null;
  };
  'session:updated': {
    restaurantId: string;
    tableSessionId: string;
  };
  'session:closed': {
    restaurantId: string;
    tableSessionId: string;
  };
  'table:service_alert': {
    restaurantId: string;
    tableSessionId: string;
    requestId: string;
  };
  'menu:stock_changed': {
    restaurantId: string;
    menuItemId: string;
    isInStock: boolean;
    stockCount: number | null;
  };
  'order:cancel_requested': {
    restaurantId: string;
    orderId: string;
    tableSessionId: string | null;
  };
}

class RealtimeBus extends EventEmitter {
  publish<K extends keyof RealtimeEventMap>(
    event: K,
    payload: RealtimeEventMap[K]
  ): void {
    this.emit(event, payload);
  }
}

export const realtimeBus = new RealtimeBus();
