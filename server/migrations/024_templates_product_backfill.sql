-- Migration 024: Backfill templates.product_id based on existing category

UPDATE templates
SET product_id = 'bandara'
WHERE LOWER(category) LIKE '%bandara%';

UPDATE templates
SET product_id = 'mingguan'
WHERE LOWER(category) LIKE '%mingguan%' OR LOWER(category) LIKE '%prospek%';

UPDATE templates
SET product_id = 'aerodrome'
WHERE LOWER(category) LIKE '%aerodrome%' OR LOWER(category) LIKE '%wind shear%';

UPDATE templates
SET product_id = 'flight'
WHERE LOWER(category) LIKE '%flight%';
