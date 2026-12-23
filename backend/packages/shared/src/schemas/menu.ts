import { z } from 'zod';
import {
  DietaryType,
  ModifierGroupType,
  StockMode,
} from '../constants/enums.js';

export const updateRestaurantSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  restaurant_type: z.string().trim().min(2).max(60).optional(),
  country_code: z.string().trim().length(2).optional(),
  state: z.string().trim().min(1).max(80).optional(),
  city: z.string().trim().min(1).max(80).optional(),
  address: z.string().trim().max(250).optional(),
  postal_code: z.string().trim().min(2).max(20).optional(),
  phone: z.string().trim().min(6).max(20).optional(),
  logo_url: z.string().url().nullable().optional(),
  brand_color_hex: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Invalid hex color')
    .optional(),
  currency_code: z.string().trim().length(3).optional(),
  timezone: z.string().trim().min(2).max(60).optional(),
  fy_start_day: z.number().int().min(1).max(31).optional(),
  fy_start_month: z.number().int().min(1).max(12).optional(),
  tax_inclusive_pricing: z.boolean().optional(),
  gst_number: z.string().trim().max(30).nullable().optional(),
  fssai_number: z.string().trim().max(30).nullable().optional(),
  is_paused: z.boolean().optional(),
  pause_message: z.string().trim().max(240).nullable().optional(),
  pause_until: z.string().datetime().nullable().optional(),
  auto_approve_followup_rounds: z.boolean().optional(),
  max_unpaid_tab_minor: z.number().int().min(0).optional(),
  onboarding_completed: z.boolean().optional(),
});

export const operatingHourSlotSchema = z
  .object({
    day_of_week: z.number().int().min(0).max(6),
    open_time_minutes: z.number().int().min(0).max(1439),
    close_time_minutes: z.number().int().min(1).max(2879),
    is_closed: z.boolean().default(false),
  })
  .refine(
    (slot) => slot.is_closed || slot.close_time_minutes > slot.open_time_minutes,
    {
      message: 'Closing time must be after opening time',
    }
  );

export const updateOperatingHoursSchema = z.object({
  slots: z.array(operatingHourSlotSchema).min(1).max(21),
});

export const createTaxSlabSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    total_rate_bps: z.number().int().min(0).max(10000),
    is_default: z.boolean().default(false),
    components: z
      .array(
        z.object({
          component_name: z.string().trim().min(1).max(40),
          rate_bps: z.number().int().min(0).max(10000),
        })
      )
      .min(1),
  })
  .refine(
    (data) =>
      data.components.reduce((sum, c) => sum + c.rate_bps, 0) ===
      data.total_rate_bps,
    {
      message: 'Sum of tax component rates must equal total_rate_bps',
    }
  );

export const createMenuItemSchema = z.object({
  category_id: z.string().min(1),
  item_code: z.string().trim().max(20).nullable().optional(),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(400).nullable().optional(),
  image_url: z.string().url().nullable().optional(),
  base_price_minor: z.number().int().min(0),
  dietary_type: z.enum([
    DietaryType.VEG,
    DietaryType.NON_VEG,
    DietaryType.EGG,
    DietaryType.VEGAN,
    DietaryType.JAIN,
  ]),
  allergen_tags: z.array(z.string().trim().min(1)).default([]),
  prep_time_minutes: z.number().int().min(1).max(180).default(15),
  is_bestseller: z.boolean().default(false),
  stock_mode: z
    .enum([StockMode.MANUAL_TOGGLE, StockMode.COUNTABLE])
    .default(StockMode.MANUAL_TOGGLE),
  stock_count: z.number().int().min(0).nullable().optional(),
  is_in_stock: z.boolean().default(true),
  is_active: z.boolean().default(true),
  available_for_delivery: z.boolean().default(true),
});

export const createModifierGroupSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    group_type: z.enum([
      ModifierGroupType.VARIANT_SIZE,
      ModifierGroupType.ADD_ON,
    ]),
    min_select: z.number().int().min(0),
    max_select: z.number().int().min(1),
    options: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(80),
          price_delta_minor: z.number().int().min(0),
          is_in_stock: z.boolean().default(true),
          sort_order: z.number().int().min(0).default(0),
        })
      )
      .min(1),
  })
  .refine((g) => g.max_select >= g.min_select, {
    message: 'max_select must be greater than or equal to min_select',
  });

export const updateTaxSlabSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    total_rate_bps: z.number().int().min(0).max(10000).optional(),
    is_default: z.boolean().optional(),
    components: z
      .array(
        z.object({
          component_name: z.string().trim().min(1).max(40),
          rate_bps: z.number().int().min(0).max(10000),
        })
      )
      .min(1)
      .optional(),
  })
  .refine(
    (data) => {
      if (data.components && data.total_rate_bps !== undefined) {
        return (
          data.components.reduce((sum, c) => sum + c.rate_bps, 0) ===
          data.total_rate_bps
        );
      }
      return true;
    },
    {
      message: 'Sum of tax component rates must equal total_rate_bps',
    }
  );

export const createMenuGroupSchema = z.object({
  name: z.string().trim().min(1).max(80),
  sort_order: z.number().int().min(0).default(0),
  is_active: z.boolean().default(true),
});

export const updateMenuGroupSchema = createMenuGroupSchema.partial();

export const createMenuCategorySchema = z.object({
  group_id: z.string().min(1),
  tax_slab_id: z.string().min(1).nullable().optional(),
  name: z.string().trim().min(1).max(80),
  sort_order: z.number().int().min(0).default(0),
  is_active: z.boolean().default(true),
});

export const updateMenuCategorySchema = createMenuCategorySchema.partial();

export const updateMenuItemSchema = createMenuItemSchema.partial();

export const updateModifierGroupSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    group_type: z
      .enum([ModifierGroupType.VARIANT_SIZE, ModifierGroupType.ADD_ON])
      .optional(),
    min_select: z.number().int().min(0).optional(),
    max_select: z.number().int().min(1).optional(),
    is_active: z.boolean().optional(),
  })
  .refine(
    (g) =>
      g.min_select === undefined ||
      g.max_select === undefined ||
      g.max_select >= g.min_select,
    {
      message: 'max_select must be greater than or equal to min_select',
    }
  );

export const upsertModifierOptionSchema = z.object({
  name: z.string().trim().min(1).max(80),
  price_delta_minor: z.number().int().min(0),
  is_in_stock: z.boolean().default(true),
  sort_order: z.number().int().min(0).default(0),
});

export const linkItemModifiersSchema = z.object({
  modifier_groups: z.array(
    z.object({
      modifier_group_id: z.string().min(1),
      sort_order: z.number().int().min(0).default(0),
    })
  ),
});

export const kdsStockToggleSchema = z.object({
  is_in_stock: z.boolean(),
  stock_count: z.number().int().min(0).nullable().optional(),
});

export const createFloorZoneSchema = z.object({
  name: z.string().trim().min(1).max(80),
  sort_order: z.number().int().min(0).default(0),
});

export const updateFloorZoneSchema = createFloorZoneSchema.partial();

export const createTableSchema = z.object({
  floor_zone_id: z.string().min(1),
  table_name: z.string().trim().min(1).max(40),
  seat_capacity: z.number().int().min(1).max(50).default(4),
  is_active: z.boolean().default(true),
});

export const updateTableSchema = createTableSchema.partial();

export type UpdateRestaurantInput = z.infer<typeof updateRestaurantSchema>;
export type UpdateOperatingHoursInput = z.infer<typeof updateOperatingHoursSchema>;
export type CreateTaxSlabInput = z.infer<typeof createTaxSlabSchema>;
export type UpdateTaxSlabInput = z.infer<typeof updateTaxSlabSchema>;
export type CreateMenuGroupInput = z.infer<typeof createMenuGroupSchema>;
export type UpdateMenuGroupInput = z.infer<typeof updateMenuGroupSchema>;
export type CreateMenuCategoryInput = z.infer<typeof createMenuCategorySchema>;
export type UpdateMenuCategoryInput = z.infer<typeof updateMenuCategorySchema>;
export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;
export type UpdateMenuItemInput = z.infer<typeof updateMenuItemSchema>;
export type CreateModifierGroupInput = z.infer<typeof createModifierGroupSchema>;
export type UpdateModifierGroupInput = z.infer<typeof updateModifierGroupSchema>;
export type UpsertModifierOptionInput = z.infer<typeof upsertModifierOptionSchema>;
export type LinkItemModifiersInput = z.infer<typeof linkItemModifiersSchema>;
export type KdsStockToggleInput = z.infer<typeof kdsStockToggleSchema>;
export type CreateFloorZoneInput = z.infer<typeof createFloorZoneSchema>;
export type UpdateFloorZoneInput = z.infer<typeof updateFloorZoneSchema>;
export type CreateTableInput = z.infer<typeof createTableSchema>;
export type UpdateTableInput = z.infer<typeof updateTableSchema>;
