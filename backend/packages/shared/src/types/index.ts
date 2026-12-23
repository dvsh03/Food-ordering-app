export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface TaxComponentSummary {
  name: string;
  rate_bps: number;
  amount_minor: number;
}

export interface PublicMenuModifierOptionDTO {
  id: string;
  name: string;
  price_delta_minor: number;
  is_in_stock: boolean;
}

export interface PublicMenuModifierGroupDTO {
  id: string;
  name: string;
  group_type: string;
  min_select: number;
  max_select: number;
  options: PublicMenuModifierOptionDTO[];
}

export interface PublicMenuItemDTO {
  id: string;
  item_code: string | null;
  name: string;
  description: string | null;
  image_url: string | null;
  base_price_minor: number;
  dietary_type: string;
  allergen_tags: string[];
  prep_time_minutes: number;
  is_bestseller: boolean;
  is_in_stock: boolean;
  modifier_groups: PublicMenuModifierGroupDTO[];
}
