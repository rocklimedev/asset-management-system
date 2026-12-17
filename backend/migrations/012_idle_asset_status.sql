-- Idle is an inventory designation. Unit availability is unchanged.
ALTER TABLE assets MODIFY COLUMN status
  ENUM('AVAILABLE','ASSIGNED','REPAIR','LOST','DAMAGED','RETIRED','DISPOSED','IDLE')
  COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'AVAILABLE';
