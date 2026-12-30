-- A PC (the CPU unit) is an inventory item of its own, with a barcode, a serial
-- number and an image. Its record in `systems` holds the parts inside it and
-- points to that item. Every other row in `systems` stays a workstation.
-- Additive and safe to run again, with the mysql client or scripts/migrate-pcs.cjs.
SET @add_pc = IF(
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'systems' AND column_name = 'pc_unit_id') = 0,
  'ALTER TABLE systems ADD COLUMN pc_unit_id CHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL, ADD UNIQUE KEY uq_systems_pc_unit (pc_unit_id), ADD CONSTRAINT fk_systems_pc_unit FOREIGN KEY (pc_unit_id) REFERENCES asset_units (id) ON DELETE SET NULL ON UPDATE CASCADE', 'DO 0');
PREPARE add_pc FROM @add_pc;
EXECUTE add_pc;
DEALLOCATE PREPARE add_pc;
