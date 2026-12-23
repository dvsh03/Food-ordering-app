import {
  DietaryType,
  InvoiceDocType,
  ModifierGroupType,
  PrismaClient,
  Role,
  StockMode,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.restaurant.findUnique({
    where: { slug: 'spice-garden-bistro' },
  });

  if (existing) {
    console.log('Seed skipped: Spice Garden Bistro already exists.');
    return;
  }

  const restaurant = await prisma.restaurant.create({
    data: {
      slug: 'spice-garden-bistro',
      name: 'Spice Garden Bistro',
      restaurant_type: 'Casual Dining',
      country_code: 'IN',
      state: 'Maharashtra',
      city: 'Pune',
      address: '24 MG Road, Camp',
      postal_code: '411001',
      phone: '+919876543210',
      brand_color_hex: '#EA580C',
      currency_code: 'INR',
      timezone: 'Asia/Kolkata',
      fy_start_day: 1,
      fy_start_month: 4,
      tax_inclusive_pricing: false,
      gst_number: '27AABCS1429B1ZB',
      fssai_number: '11524001000123',
      onboarding_completed: true,
    },
  });

  // 1. Gap-free Invoice & Credit Note sequences
  await prisma.invoiceSequence.createMany({
    data: [
      {
        restaurant_id: restaurant.id,
        fiscal_year: '2026-27',
        doc_type: InvoiceDocType.INVOICE,
        last_number: 0,
      },
      {
        restaurant_id: restaurant.id,
        fiscal_year: '2026-27',
        doc_type: InvoiceDocType.CREDIT_NOTE,
        last_number: 0,
      },
    ],
  });

  // 2. Tax Slabs (5% Food, 18% Packaged Beverages)
  const foodTaxSlab = await prisma.taxSlab.create({
    data: {
      restaurant_id: restaurant.id,
      name: 'Food GST 5%',
      total_rate_bps: 500,
      is_default: true,
      components: {
        create: [
          { component_name: 'CGST', rate_bps: 250 },
          { component_name: 'SGST', rate_bps: 250 },
        ],
      },
    },
  });

  const bevTaxSlab = await prisma.taxSlab.create({
    data: {
      restaurant_id: restaurant.id,
      name: 'Beverages GST 18%',
      total_rate_bps: 1800,
      is_default: false,
      components: {
        create: [
          { component_name: 'CGST', rate_bps: 900 },
          { component_name: 'SGST', rate_bps: 900 },
        ],
      },
    },
  });

  // 3. Operating Hours (Sun-Thu 11:00-23:30, Fri-Sat 11:00-01:00 next day)
  const hoursData = [0, 1, 2, 3, 4, 5, 6].map((day) => ({
    restaurant_id: restaurant.id,
    day_of_week: day,
    open_time_minutes: 11 * 60,
    close_time_minutes: day === 5 || day === 6 ? 25 * 60 : 23 * 60 + 30,
    is_closed: false,
  }));
  await prisma.operatingHour.createMany({ data: hoursData });

  // 4. Kitchen Stations / Menu Groups & Categories
  const hotKitchen = await prisma.menuGroup.create({
    data: { restaurant_id: restaurant.id, name: 'Hot Kitchen', sort_order: 1 },
  });
  const barDrinks = await prisma.menuGroup.create({
    data: { restaurant_id: restaurant.id, name: 'Bar & Drinks', sort_order: 2 },
  });

  const catStarters = await prisma.menuCategory.create({
    data: {
      restaurant_id: restaurant.id,
      group_id: hotKitchen.id,
      tax_slab_id: foodTaxSlab.id,
      name: 'Starters',
      sort_order: 1,
    },
  });
  const catMains = await prisma.menuCategory.create({
    data: {
      restaurant_id: restaurant.id,
      group_id: hotKitchen.id,
      tax_slab_id: foodTaxSlab.id,
      name: 'Mains & Breads',
      sort_order: 2,
    },
  });
  const catDrinks = await prisma.menuCategory.create({
    data: {
      restaurant_id: restaurant.id,
      group_id: barDrinks.id,
      tax_slab_id: bevTaxSlab.id,
      name: 'Cold Beverages',
      sort_order: 3,
    },
  });

  // 5. Staff Accounts (Owner + 2 Waiters + 1 Kitchen Cook)
  const ownerPasswordHash = await bcrypt.hash('Owner@1234', 10);
  const pin1111 = await bcrypt.hash('1111', 10);
  const pin2222 = await bcrypt.hash('2222', 10);
  const pin3333 = await bcrypt.hash('3333', 10);
  const pin4444 = await bcrypt.hash('4444', 10);

  await prisma.staffUser.createMany({
    data: [
      {
        restaurant_id: restaurant.id,
        full_name: 'Vikram Mehta (Owner)',
        email: 'owner@spicegarden.local',
        password_hash: ownerPasswordHash,
        pin_hash: pin1111,
        role: Role.OWNER,
      },
      {
        restaurant_id: restaurant.id,
        full_name: 'Amit Sharma',
        pin_hash: pin2222,
        role: Role.WAITER_CASHIER,
      },
      {
        restaurant_id: restaurant.id,
        full_name: 'Priya Nair',
        pin_hash: pin3333,
        role: Role.WAITER_CASHIER,
      },
      {
        restaurant_id: restaurant.id,
        full_name: 'Chef Rohan',
        pin_hash: pin4444,
        role: Role.KITCHEN,
        assigned_station_ids: [hotKitchen.id],
      },
    ],
  });

  // 6. Floors & 6 Tables with opaque QR tokens
  const mainHall = await prisma.floorZone.create({
    data: { restaurant_id: restaurant.id, name: 'Main Hall', sort_order: 1 },
  });
  const patio = await prisma.floorZone.create({
    data: { restaurant_id: restaurant.id, name: 'Patio', sort_order: 2 },
  });

  await prisma.restaurantTable.createMany({
    data: [
      { restaurant_id: restaurant.id, floor_zone_id: mainHall.id, table_name: 'Table 1', seat_capacity: 4, qr_token: 't1k9p2m7x4a1' },
      { restaurant_id: restaurant.id, floor_zone_id: mainHall.id, table_name: 'Table 2', seat_capacity: 4, qr_token: 't2q8w5n3z9b2' },
      { restaurant_id: restaurant.id, floor_zone_id: mainHall.id, table_name: 'Table 3', seat_capacity: 2, qr_token: 't3r7v4c6y8m3' },
      { restaurant_id: restaurant.id, floor_zone_id: mainHall.id, table_name: 'Table 4', seat_capacity: 6, qr_token: 't4h6j2d9f1n4' },
      { restaurant_id: restaurant.id, floor_zone_id: patio.id, table_name: 'Table 5', seat_capacity: 4, qr_token: 't5p3x9k4m2q5' },
      { restaurant_id: restaurant.id, floor_zone_id: patio.id, table_name: 'Table 6', seat_capacity: 4, qr_token: 't6s8l1v5w7r6' },
    ],
  });

  // 7. Modifier Groups (Size + Add-Ons)
  const portionSizeGroup = await prisma.modifierGroup.create({
    data: {
      restaurant_id: restaurant.id,
      name: 'Portion Size',
      group_type: ModifierGroupType.VARIANT_SIZE,
      min_select: 1,
      max_select: 1,
      options: {
        create: [
          { name: 'Half (4 pcs)', price_delta_minor: 0, sort_order: 1 },
          { name: 'Full (8 pcs)', price_delta_minor: 14000, sort_order: 2 },
        ],
      },
    },
  });

  const extraDipsGroup = await prisma.modifierGroup.create({
    data: {
      restaurant_id: restaurant.id,
      name: 'Extra Dips & Add-Ons',
      group_type: ModifierGroupType.ADD_ON,
      min_select: 0,
      max_select: 3,
      options: {
        create: [
          { name: 'Extra Mint Chutney', price_delta_minor: 2500, sort_order: 1 },
          { name: 'Extra Butter', price_delta_minor: 3500, sort_order: 2 },
          { name: 'Extra Cheese', price_delta_minor: 5000, sort_order: 3 },
        ],
      },
    },
  });

  // 8. 12 Sample Menu Items (including 2 countable sodas)
  const paneerTikka = await prisma.menuItem.create({
    data: {
      restaurant_id: restaurant.id,
      category_id: catStarters.id,
      item_code: 'S01',
      name: 'Paneer Tikka',
      description: 'Charcoal-grilled cottage cheese marinated in spices.',
      base_price_minor: 22000,
      dietary_type: DietaryType.VEG,
      allergen_tags: ['DAIRY'],
      prep_time_minutes: 15,
      is_bestseller: true,
    },
  });

  await prisma.menuItemModifierGroup.createMany({
    data: [
      { menu_item_id: paneerTikka.id, modifier_group_id: portionSizeGroup.id, sort_order: 1 },
      { menu_item_id: paneerTikka.id, modifier_group_id: extraDipsGroup.id, sort_order: 2 },
    ],
  });

  const otherDishes = [
    { category_id: catStarters.id, item_code: 'S02', name: 'Crispy Corn', description: 'Wok-tossed sweet corn kernels with bell peppers.', base_price_minor: 19000, dietary_type: DietaryType.VEGAN, allergen_tags: [], prep_time_minutes: 12, is_bestseller: false },
    { category_id: catStarters.id, item_code: 'S03', name: 'Chicken Tikka', description: 'Tandoor-roasted spiced chicken morsels.', base_price_minor: 29000, dietary_type: DietaryType.NON_VEG, allergen_tags: ['DAIRY'], prep_time_minutes: 18, is_bestseller: true },
    { category_id: catStarters.id, item_code: 'S04', name: 'Hara Bhara Kabab', description: 'Spinach, green peas, and potato patties.', base_price_minor: 21000, dietary_type: DietaryType.VEG, allergen_tags: ['NUTS'], prep_time_minutes: 14, is_bestseller: false },
    { category_id: catMains.id, item_code: 'M01', name: 'Dal Makhani', description: 'Slow-simmered black lentils finished with cream and butter.', base_price_minor: 28000, dietary_type: DietaryType.VEG, allergen_tags: ['DAIRY'], prep_time_minutes: 15, is_bestseller: true },
    { category_id: catMains.id, item_code: 'M02', name: 'Butter Chicken', description: 'Classic creamy tomato gravy with tandoori chicken.', base_price_minor: 36000, dietary_type: DietaryType.NON_VEG, allergen_tags: ['DAIRY', 'NUTS'], prep_time_minutes: 20, is_bestseller: true },
    { category_id: catMains.id, item_code: 'M03', name: 'Veg Dum Biryani', description: 'Aromatic basmati rice cooked with seasonal vegetables.', base_price_minor: 31000, dietary_type: DietaryType.VEG, allergen_tags: ['DAIRY'], prep_time_minutes: 20, is_bestseller: false },
    { category_id: catMains.id, item_code: 'M04', name: 'Butter Naan', description: 'Soft tandoor-baked flatbread brushed with butter.', base_price_minor: 6500, dietary_type: DietaryType.VEG, allergen_tags: ['GLUTEN', 'DAIRY'], prep_time_minutes: 6, is_bestseller: false },
    { category_id: catMains.id, item_code: 'M05', name: 'Garlic Naan', description: 'Tandoor flatbread topped with roasted garlic and coriander.', base_price_minor: 8000, dietary_type: DietaryType.VEG, allergen_tags: ['GLUTEN', 'DAIRY'], prep_time_minutes: 7, is_bestseller: true },
    { category_id: catDrinks.id, item_code: 'D01', name: 'Fresh Lime Soda', description: 'Chilled sparkling lime drink (sweet & salted).', base_price_minor: 9000, dietary_type: DietaryType.VEGAN, allergen_tags: [], prep_time_minutes: 4, is_bestseller: true },
    { category_id: catDrinks.id, item_code: 'D02', name: 'Classic Coke Can (330ml)', description: 'Chilled Coca-Cola 330ml can.', base_price_minor: 7000, dietary_type: DietaryType.VEGAN, allergen_tags: [], prep_time_minutes: 2, is_bestseller: false, stock_mode: StockMode.COUNTABLE, stock_count: 24 },
    { category_id: catDrinks.id, item_code: 'D03', name: 'Diet Coke Can (330ml)', description: 'Chilled zero-sugar Diet Coke 330ml can.', base_price_minor: 7500, dietary_type: DietaryType.VEGAN, allergen_tags: [], prep_time_minutes: 2, is_bestseller: false, stock_mode: StockMode.COUNTABLE, stock_count: 18 },
  ];

  await prisma.menuItem.createMany({
    data: otherDishes.map((dish) => ({
      restaurant_id: restaurant.id,
      ...dish,
    })),
  });

  console.log('Seed completed for Spice Garden Bistro.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
