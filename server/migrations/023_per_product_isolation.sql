-- Migration 023: Isolate narrative templates per product/form

ALTER TABLE templates
  ADD COLUMN IF NOT EXISTS product_id VARCHAR(32) DEFAULT 'harian';

CREATE INDEX IF NOT EXISTS idx_templates_product_id ON templates(product_id);
