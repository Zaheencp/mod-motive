-- Mod-Motive Car Accessories Shop POS Schema
-- Run against PostgreSQL 13+ (or Neon/Supabase PostgreSQL)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku VARCHAR(64) UNIQUE,
  name VARCHAR(255) NOT NULL,
  category VARCHAR(100),
  cost_price NUMERIC(10, 2) NOT NULL CHECK (cost_price >= 0),
  sell_price NUMERIC(10, 2) NOT NULL CHECK (sell_price >= 0),
  stock_qty INT NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  low_stock_limit INT NOT NULL DEFAULT 3 CHECK (low_stock_limit >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no SERIAL UNIQUE,
  customer_name VARCHAR(255),
  customer_phone VARCHAR(32),
  car_model VARCHAR(120),
  labor_charge NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (labor_charge >= 0),
  discount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total_amount NUMERIC(10, 2) NOT NULL,
  total_profit NUMERIC(10, 2) NOT NULL,
  payment_mode VARCHAR(16) NOT NULL DEFAULT 'CASH',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  product_name VARCHAR(255) NOT NULL,
  qty INT NOT NULL CHECK (qty > 0),
  cost_price_snapshot NUMERIC(10, 2) NOT NULL,
  sell_price_snapshot NUMERIC(10, 2) NOT NULL
);

-- Ensure existing databases allow deleting products while keeping invoice item snapshots
ALTER TABLE invoice_items
  ALTER COLUMN product_id DROP NOT NULL;

DO $$
DECLARE
  fk_name text;
BEGIN
  SELECT tc.constraint_name INTO fk_name
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu
    ON tc.constraint_name = kcu.constraint_name
   AND tc.table_schema = kcu.table_schema
  WHERE tc.table_schema = 'public'
    AND tc.table_name = 'invoice_items'
    AND tc.constraint_type = 'FOREIGN KEY'
    AND kcu.column_name = 'product_id';

  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE invoice_items DROP CONSTRAINT %I', fk_name);
  END IF;

  ALTER TABLE invoice_items
    ADD CONSTRAINT invoice_items_product_id_fkey
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL;
END $$;

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  category VARCHAR(64) NOT NULL,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice_id ON invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date DESC, created_at DESC);
