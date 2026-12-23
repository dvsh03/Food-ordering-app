import { DeviceType, Role } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
      staff?: {
        id: string;
        restaurant_id: string;
        role: Role;
        full_name: string;
        assigned_station_ids: string[] | null;
        assigned_floor_ids: string[] | null;
      };
      registeredDevice?: {
        id: string;
        restaurant_id: string;
        device_name: string;
        device_type: DeviceType;
      };
      overrideManager?: {
        id: string;
        full_name: string;
        role: Role;
      };
      guestSession?: {
        device_token: string;
        restaurant_id: string;
        table_session_id: string;
      };
    }
  }
}

export {};
