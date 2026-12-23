-- Append these partial unique indexes to the first generated Prisma migration.sql
-- (Prisma schema syntax does not natively support WHERE clauses on @@unique).

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_gateway_id
  ON payments(gateway_payment_id)
  WHERE gateway_payment_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_daily_pickup_token
  ON orders(restaurant_id, business_date, pickup_token)
  WHERE pickup_token IS NOT NULL;
