-- Every unit gets a barcode number of its own when it is created, a built PC included.
-- The database gives the number, so no screen, import or script can miss it, and a
-- number is never given twice. Units that exist already are numbered here.
-- Additive and safe to run again, with the mysql client or scripts/migrate-barcodes.cjs.
-- Run in one connection with application writes paused and a database backup.
SET @add_barcode = IF(
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'asset_units' AND column_name = 'barcode') = 0,
  'ALTER TABLE asset_units ADD COLUMN barcode BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, ADD UNIQUE KEY uq_asset_units_barcode (barcode)', 'DO 0');
PREPARE add_barcode FROM @add_barcode;
EXECUTE add_barcode;
DEALLOCATE PREPARE add_barcode;

-- Eight digits from the start, so every barcode has the same length.
-- Units of the same item get numbers that follow each other.
-- Use an ordered AUTO_INCREMENT temporary table instead of window functions
-- (which are unavailable on MySQL 5.7). Only number unfinished units.
DROP TEMPORARY TABLE IF EXISTS migration_017_barcode_order;
CREATE TEMPORARY TABLE migration_017_barcode_order (
  n BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  id CHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL UNIQUE
) ENGINE=InnoDB;

INSERT INTO migration_017_barcode_order (id)
SELECT x.id
FROM asset_units x JOIN assets a ON a.id = x.asset_id
WHERE x.barcode < 10000000
ORDER BY a.createdAt, a.name, a.id, CHAR_LENGTH(x.unit_code), x.unit_code, x.id;

-- Start above both existing barcodes and the current allocator, so a retry
-- cannot collide with an already issued barcode or rewind the sequence.
SET @barcode_base = (
  SELECT GREATEST(10000000, COALESCE(MAX(barcode), 0),
    COALESCE((SELECT AUTO_INCREMENT FROM information_schema.tables
      WHERE table_schema = DATABASE() AND table_name = 'asset_units'), 1) - 1)
  FROM asset_units
);

UPDATE asset_units u JOIN migration_017_barcode_order o ON o.id = u.id
SET u.barcode = @barcode_base + o.n, u.updatedAt = u.updatedAt
WHERE u.barcode < 10000000;
DROP TEMPORARY TABLE migration_017_barcode_order;

-- Explicitly advance the allocator, including on older MySQL versions where
-- updating an AUTO_INCREMENT column may not advance the next generated value.
SET @next_barcode = (SELECT GREATEST(@barcode_base, COALESCE(MAX(barcode), 0)) + 1 FROM asset_units);
SET @set_barcode_sequence = CONCAT('ALTER TABLE asset_units AUTO_INCREMENT = ', @next_barcode);
PREPARE set_barcode_sequence FROM @set_barcode_sequence;
EXECUTE set_barcode_sequence;
DEALLOCATE PREPARE set_barcode_sequence;
