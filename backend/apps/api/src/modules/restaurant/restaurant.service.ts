import {
  ApiErrorCode,
  type CreateTaxSlabInput,
  type UpdateOperatingHoursInput,
  type UpdateRestaurantInput,
  type UpdateTaxSlabInput,
} from '@food-platform/shared';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';

export async function getAdminRestaurant(restaurantId: string) {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    include: {
      operating_hours: {
        orderBy: [{ day_of_week: 'asc' }, { open_time_minutes: 'asc' }],
      },
      tax_slabs: {
        where: { is_active: true },
        include: { components: true },
        orderBy: [{ is_default: 'desc' }, { name: 'asc' }],
      },
    },
  });

  if (!restaurant) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Restaurant not found.');
  }

  return restaurant;
}

export async function updateAdminRestaurant(
  restaurantId: string,
  input: UpdateRestaurantInput
) {
  const { pause_until, ...rest } = input;

  return prisma.restaurant.update({
    where: { id: restaurantId },
    data: {
      ...rest,
      ...(pause_until !== undefined
        ? { pause_until: pause_until ? new Date(pause_until) : null }
        : {}),
    },
  });
}

export async function replaceOperatingHours(
  restaurantId: string,
  input: UpdateOperatingHoursInput
) {
  // Validate non-overlapping open slots within each day_of_week
  const slotsByDay = new Map<number, typeof input.slots>();
  for (const slot of input.slots) {
    const list = slotsByDay.get(slot.day_of_week) ?? [];
    list.push(slot);
    slotsByDay.set(slot.day_of_week, list);
  }

  for (const [day, daySlots] of slotsByDay.entries()) {
    const openSlots = daySlots
      .filter((s) => !s.is_closed)
      .sort((a, b) => a.open_time_minutes - b.open_time_minutes);

    if (openSlots.length > 0 && daySlots.some((s) => s.is_closed)) {
      throw new AppError(
        400,
        ApiErrorCode.VALIDATION_ERROR,
        `Day ${day} cannot mix closed and open shift slots.`
      );
    }

    for (let i = 1; i < openSlots.length; i++) {
      if (openSlots[i].open_time_minutes < openSlots[i - 1].close_time_minutes) {
        throw new AppError(
          400,
          ApiErrorCode.VALIDATION_ERROR,
          `Overlapping operating hours on day ${day}.`
        );
      }
    }
  }

  return prisma.$transaction(async (tx) => {
    await tx.operatingHour.deleteMany({
      where: { restaurant_id: restaurantId },
    });

    await tx.operatingHour.createMany({
      data: input.slots.map((slot) => ({
        restaurant_id: restaurantId,
        day_of_week: slot.day_of_week,
        open_time_minutes: slot.is_closed ? 0 : slot.open_time_minutes,
        close_time_minutes: slot.is_closed ? 0 : slot.close_time_minutes,
        is_closed: slot.is_closed,
      })),
    });

    return tx.operatingHour.findMany({
      where: { restaurant_id: restaurantId },
      orderBy: [{ day_of_week: 'asc' }, { open_time_minutes: 'asc' }],
    });
  });
}

export async function listTaxSlabs(restaurantId: string) {
  return prisma.taxSlab.findMany({
    where: { restaurant_id: restaurantId, is_active: true },
    include: { components: true },
    orderBy: [{ is_default: 'desc' }, { name: 'asc' }],
  });
}

export async function createTaxSlab(
  restaurantId: string,
  input: CreateTaxSlabInput
) {
  return prisma.$transaction(async (tx) => {
    if (input.is_default) {
      await tx.taxSlab.updateMany({
        where: { restaurant_id: restaurantId, is_default: true },
        data: { is_default: false },
      });
    }

    return tx.taxSlab.create({
      data: {
        restaurant_id: restaurantId,
        name: input.name,
        total_rate_bps: input.total_rate_bps,
        is_default: input.is_default,
        components: {
          create: input.components.map((c) => ({
            component_name: c.component_name,
            rate_bps: c.rate_bps,
          })),
        },
      },
      include: { components: true },
    });
  });
}

export async function updateTaxSlab(
  restaurantId: string,
  slabId: string,
  input: UpdateTaxSlabInput
) {
  const existing = await prisma.taxSlab.findFirst({
    where: { id: slabId, restaurant_id: restaurantId, is_active: true },
    include: { components: true },
  });

  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Tax slab not found.');
  }

  const nextRateBps = input.total_rate_bps ?? existing.total_rate_bps;
  const nextComponentsSum = input.components
    ? input.components.reduce((sum, c) => sum + c.rate_bps, 0)
    : existing.components.reduce((sum, c) => sum + c.rate_bps, 0);

  if (nextComponentsSum !== nextRateBps) {
    throw new AppError(
      400,
      ApiErrorCode.VALIDATION_ERROR,
      'Sum of tax component rates must equal total_rate_bps.'
    );
  }

  return prisma.$transaction(async (tx) => {
    if (input.is_default === true) {
      await tx.taxSlab.updateMany({
        where: {
          restaurant_id: restaurantId,
          is_default: true,
          id: { not: slabId },
        },
        data: { is_default: false },
      });
    }

    if (input.components) {
      await tx.taxComponent.deleteMany({ where: { tax_slab_id: slabId } });
      await tx.taxComponent.createMany({
        data: input.components.map((c) => ({
          tax_slab_id: slabId,
          component_name: c.component_name,
          rate_bps: c.rate_bps,
        })),
      });
    }

    return tx.taxSlab.update({
      where: { id: slabId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.total_rate_bps !== undefined
          ? { total_rate_bps: input.total_rate_bps }
          : {}),
        ...(input.is_default !== undefined
          ? { is_default: input.is_default }
          : {}),
      },
      include: { components: true },
    });
  });
}

export async function deleteTaxSlab(restaurantId: string, slabId: string) {
  const existing = await prisma.taxSlab.findFirst({
    where: { id: slabId, restaurant_id: restaurantId, is_active: true },
  });

  if (!existing) {
    throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Tax slab not found.');
  }

  if (existing.is_default) {
    throw new AppError(
      400,
      ApiErrorCode.VALIDATION_ERROR,
      'Set another tax slab as default before deleting this slab.'
    );
  }

  await prisma.taxSlab.update({
    where: { id: slabId },
    data: { is_active: false },
  });

  return { deleted: true, id: slabId };
}
