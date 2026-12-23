import crypto from 'node:crypto';
import {
  ApiErrorCode,
  type CreateFloorZoneInput,
  type CreateTableInput,
  type UpdateFloorZoneInput,
  type UpdateTableInput,
} from '@food-platform/shared';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';

const QR_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function generateOpaqueQrToken(length: number = 12): string {
  const bytes = crypto.randomBytes(length);
  let token = '';
  for (let i = 0; i < length; i++) {
    token += QR_ALPHABET[bytes[i] % QR_ALPHABET.length];
  }
  return token;
}

export async function listFloorsAndTables(restaurantId: string) {
  const floors = await prisma.floorZone.findMany({
    where: { restaurant_id: restaurantId },
    include: {
      tables: {
        where: { is_active: true },
        orderBy: [{ table_name: 'asc' }],
      },
    },
    orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
  });

  return { floors };
}

export async function createFloorZone(
  restaurantId: string,
  input: CreateFloorZoneInput
) {
  return prisma.floorZone.create({
    data: { restaurant_id: restaurantId, ...input },
  });
}

export async function updateFloorZone(
  restaurantId: string,
  floorId: string,
  input: UpdateFloorZoneInput
) {
  const existing = await prisma.floorZone.findFirst({
    where: { id: floorId, restaurant_id: restaurantId },
  });
  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Floor zone not found.');
  }

  return prisma.floorZone.update({
    where: { id: floorId },
    data: input,
  });
}

export async function deleteFloorZone(restaurantId: string, floorId: string) {
  const existing = await prisma.floorZone.findFirst({
    where: { id: floorId, restaurant_id: restaurantId },
    include: {
      tables: { where: { is_active: true }, select: { id: true } },
    },
  });
  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Floor zone not found.');
  }

  if (existing.tables.length > 0) {
    throw new AppError(
      409,
      'FLOOR_HAS_ACTIVE_TABLES',
      'Remove or move active tables before deleting this floor.'
    );
  }

  await prisma.floorZone.delete({ where: { id: floorId } });
  return { deleted: true, id: floorId };
}

export async function createTable(restaurantId: string, input: CreateTableInput) {
  const floor = await prisma.floorZone.findFirst({
    where: { id: input.floor_zone_id, restaurant_id: restaurantId },
  });
  if (!floor) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Floor zone not found.');
  }

  const qrToken = generateOpaqueQrToken(12);

  return prisma.restaurantTable.create({
    data: {
      restaurant_id: restaurantId,
      floor_zone_id: input.floor_zone_id,
      table_name: input.table_name,
      seat_capacity: input.seat_capacity,
      qr_token: qrToken,
      is_active: input.is_active,
    },
    include: { floor_zone: { select: { id: true, name: true } } },
  });
}

export async function updateTable(
  restaurantId: string,
  tableId: string,
  input: UpdateTableInput
) {
  const existing = await prisma.restaurantTable.findFirst({
    where: { id: tableId, restaurant_id: restaurantId },
  });
  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Table not found.');
  }

  if (input.floor_zone_id) {
    const floor = await prisma.floorZone.findFirst({
      where: { id: input.floor_zone_id, restaurant_id: restaurantId },
    });
    if (!floor) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Floor zone not found.');
    }
  }

  return prisma.restaurantTable.update({
    where: { id: tableId },
    data: input,
    include: { floor_zone: { select: { id: true, name: true } } },
  });
}

export async function regenerateTableQr(restaurantId: string, tableId: string) {
  const existing = await prisma.restaurantTable.findFirst({
    where: { id: tableId, restaurant_id: restaurantId, is_active: true },
  });
  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Table not found.');
  }

  const qrToken = generateOpaqueQrToken(12);
  return prisma.restaurantTable.update({
    where: { id: tableId },
    data: { qr_token: qrToken },
    select: { id: true, table_name: true, qr_token: true },
  });
}

export async function deleteTable(restaurantId: string, tableId: string) {
  const existing = await prisma.restaurantTable.findFirst({
    where: { id: tableId, restaurant_id: restaurantId },
  });
  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Table not found.');
  }

  await prisma.restaurantTable.update({
    where: { id: tableId },
    data: { is_active: false },
  });
  return { deleted: true, id: tableId };
}
