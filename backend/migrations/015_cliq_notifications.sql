-- Workstation identifier columns are added conditionally by scripts/migrate-cliq.cjs.
CREATE TABLE IF NOT EXISTS cliq_notification_settings (
  id TINYINT PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  destinationType ENUM('channel','chat') NOT NULL DEFAULT 'channel',
  destination VARCHAR(255) NOT NULL DEFAULT ''
) ENGINE=InnoDB;
INSERT IGNORE INTO cliq_notification_settings (id) VALUES (1);
CREATE TABLE IF NOT EXISTS cliq_notification_outbox (
  id CHAR(36) PRIMARY KEY,
  eventKey VARCHAR(100) NOT NULL UNIQUE,
  kind VARCHAR(32) NOT NULL,
  entityId CHAR(36) NOT NULL,
  destinationType ENUM('channel','chat') NOT NULL,
  destination VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  parentKey VARCHAR(100) NULL,
  messageId VARCHAR(255) NULL,
  status ENUM('PENDING','SENDING','SENT','FAILED') NOT NULL DEFAULT 'PENDING',
  errorCode VARCHAR(100) NULL,
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updatedAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX cliq_pending (status, createdAt)
) ENGINE=InnoDB;
