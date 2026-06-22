-- Run this ONLY if you already ran `npm run db:setup` before this update.
-- (CREATE TABLE IF NOT EXISTS in ddl.sql will not retrofit columns onto an
-- existing table, so a fresh install does not need this file.)
-- Requires MySQL 8.0.29+ / MariaDB 10.0+ for "IF NOT EXISTS" on ADD COLUMN/INDEX.
-- On older MySQL, drop the "IF NOT EXISTS" clauses below and run once.
USE test_e_purenest_db;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS invoice_no VARCHAR(50) UNIQUE AFTER vendor_id;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS gateway_token    VARCHAR(255) AFTER transaction_id,
  ADD COLUMN IF NOT EXISTS gateway_response JSON         AFTER gateway_token,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
  ADD INDEX  IF NOT EXISTS idx_payments_token (gateway_token);

-- Backfill invoice numbers for any pre-existing orders so the unique
-- constraint doesn't choke on a wave of NULLs being treated as distinct
-- (MySQL allows multiple NULLs in a UNIQUE column, so this is optional
-- housekeeping rather than a strict requirement).
UPDATE orders SET invoice_no = CONCAT('INV-', UPPER(SUBSTRING(order_id, 1, 8)))
WHERE invoice_no IS NULL;
