-- Receiving records (who, when, photo, bill) and photos of a single piece.
-- Additive and safe to run again, with the mysql client or scripts/migrate-simple.cjs.
CREATE TABLE IF NOT EXISTS asset_receipts (
  id CHAR(36) COLLATE utf8mb4_unicode_ci NOT NULL PRIMARY KEY,
  asset_id CHAR(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  received_by_id CHAR(36) COLLATE utf8mb4_unicode_ci NULL,
  received_by_name VARCHAR(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  received_on DATE NOT NULL,
  photo_key VARCHAR(500) NULL, photo_url VARCHAR(1000) NULL,
  bill_key VARCHAR(500) NULL, bill_url VARCHAR(1000) NULL, bill_name VARCHAR(255) NULL,
  created_by CHAR(36) COLLATE utf8mb4_unicode_ci NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_asset_receipts_asset (asset_id),
  CONSTRAINT fk_asset_receipts_asset FOREIGN KEY (asset_id) REFERENCES assets (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_asset_receipts_employee FOREIGN KEY (received_by_id) REFERENCES employees (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Adds asset_units.photos only when it is missing (works on MySQL and MariaDB).
SET @add_photos = IF(
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'asset_units' AND column_name = 'photos') = 0,
  'ALTER TABLE asset_units ADD COLUMN photos JSON NULL', 'DO 0');
PREPARE add_photos FROM @add_photos;
EXECUTE add_photos;
DEALLOCATE PREPARE add_photos;
