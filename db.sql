/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET NAMES utf8 */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

CREATE DATABASE IF NOT EXISTS `spsyn8lm_asset_management` /*!40100 DEFAULT CHARACTER SET utf8 COLLATE utf8_unicode_ci */;
USE `spsyn8lm_asset_management`;

CREATE TABLE IF NOT EXISTS `asset_assignments` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `asset_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `asset_unit_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `employee_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `system_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `assignedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `returnedAt` datetime DEFAULT NULL,
  `assigned_by` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('ACTIVE','RETURNED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `notes` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  KEY `idx_asset_assignments_asset_id` (`asset_id`),
  KEY `idx_asset_assignments_employee_id` (`employee_id`),
  KEY `idx_asset_assignments_status` (`status`),
  KEY `fk_asset_assignments_assigned_by` (`assigned_by`),
  KEY `idx_asset_assignments_system_id` (`system_id`),
  KEY `idx_asset_assignments_asset_unit_id` (`asset_unit_id`) USING BTREE,
  CONSTRAINT `fk_asset_assignments_asset` FOREIGN KEY (`asset_id`) REFERENCES `assets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_assignments_asset_unit` FOREIGN KEY (`asset_unit_id`) REFERENCES `asset_units` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_assignments_assigned_by` FOREIGN KEY (`assigned_by`) REFERENCES `users` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_assignments_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_assignments_system` FOREIGN KEY (`system_id`) REFERENCES `systems` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `asset_categories` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `type` enum('HARDWARE','SOFTWARE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `organisation_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_asset_categories_type` (`type`),
  KEY `idx_asset_categories_organisation_id` (`organisation_id`),
  KEY `idx_asset_categories_isActive` (`isActive`),
  CONSTRAINT `fk_asset_categories_organisation` FOREIGN KEY (`organisation_id`) REFERENCES `organisations` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `asset_categories` (`id`, `name`, `description`, `type`, `organisation_id`, `isActive`, `createdAt`, `updatedAt`) VALUES
	('320446fb-8650-4227-ba6a-638d50de8ec7', 'PROCESSOR', NULL, 'HARDWARE', NULL, 1, '2026-09-22 10:58:50', '2026-09-22 10:58:50'),
	('33b2a41a-bb48-495d-a1a2-4bfbf4754eba', 'Mobile Phone', NULL, 'HARDWARE', NULL, 1, '2026-09-04 11:11:45', '2026-09-04 11:20:38'),
	('4bf9258c-0b78-443b-a006-f095ecf1e3d7', 'Desktop PC', NULL, 'HARDWARE', NULL, 1, '2026-09-04 11:11:45', '2026-09-04 11:20:38'),
	('4dca4123-5c9f-4c97-b39a-6a11d8aaff89', 'Mobile charger', NULL, 'HARDWARE', NULL, 1, '2026-09-25 10:22:24', '2026-09-25 10:22:24'),
	('541446ba-d940-440d-bcbd-2024fd84cd98', 'Monitor', NULL, 'HARDWARE', NULL, 1, '2026-09-04 11:11:45', '2026-09-04 11:20:38'),
	('5d22ac53-bc95-4c02-9065-6ae1e214d074', 'Ipad', NULL, 'HARDWARE', NULL, 1, '2026-10-05 11:36:13', '2026-10-05 11:36:13'),
	('6794959b-1c91-48f9-8263-4d70b75a57b6', 'Mouse', NULL, 'HARDWARE', NULL, 1, '2026-09-04 11:11:45', '2026-09-04 11:20:38'),
	('76d8dec2-34c2-4ab8-88bb-cc9eba7c3fb8', 'Laptop', NULL, 'HARDWARE', NULL, 1, '2026-09-04 11:11:45', '2026-09-04 11:20:38'),
	('8fb08e68-d43d-4e2d-b2ed-62ab87456f12', 'Tablet', NULL, 'HARDWARE', NULL, 1, '2026-09-04 11:11:45', '2026-09-04 11:20:38'),
	('948867de-c0d9-4154-8532-3ebb98f4fb7a', 'Speaker', NULL, 'HARDWARE', NULL, 1, '2026-09-04 11:11:45', '2026-09-04 11:20:38'),
	('ac75d312-0e65-4b4c-942f-e0cef96279fb', 'Software', 'Software applications, tools and licenses installed on systems', 'SOFTWARE', NULL, 1, '2026-09-28 15:27:00', '2026-09-28 15:27:00'),
	('dddd1bb5-df08-4468-a7b8-a29775a727f1', 'Camera', NULL, 'HARDWARE', NULL, 1, '2026-09-04 11:11:45', '2026-09-04 11:20:38'),
	('fff3c6ab-3471-4da6-ab01-fb20a193cbdf', 'Keyboard', NULL, 'HARDWARE', NULL, 1, '2026-09-04 11:11:45', '2026-09-04 11:20:38');

CREATE TABLE IF NOT EXISTS `asset_history` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `asset_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `asset_unit_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `action` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `performedBy` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `fromValue` text COLLATE utf8mb4_unicode_ci,
  `toValue` text COLLATE utf8mb4_unicode_ci,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_asset_history_asset_id` (`asset_id`),
  KEY `idx_asset_history_createdAt` (`createdAt`),
  KEY `idx_asset_history_asset_unit_id` (`asset_unit_id`) USING BTREE,
  CONSTRAINT `fk_asset_history_asset` FOREIGN KEY (`asset_id`) REFERENCES `assets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_history_asset_unit` FOREIGN KEY (`asset_unit_id`) REFERENCES `asset_units` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `asset_transfers` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `asset_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `from_employee_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `to_employee_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `requested_by_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `approved_by_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('PENDING','APPROVED','REJECTED','COMPLETED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'COMPLETED',
  `reason` text COLLATE utf8mb4_unicode_ci,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `approvedAt` datetime DEFAULT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_asset_transfers_asset_id` (`asset_id`),
  KEY `idx_asset_transfers_from_employee_id` (`from_employee_id`),
  KEY `idx_asset_transfers_to_employee_id` (`to_employee_id`),
  KEY `idx_asset_transfers_status` (`status`),
  KEY `idx_asset_transfers_requested_by_id` (`requested_by_id`),
  KEY `idx_asset_transfers_approved_by_id` (`approved_by_id`),
  CONSTRAINT `fk_asset_transfers_approved_by` FOREIGN KEY (`approved_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_transfers_asset` FOREIGN KEY (`asset_id`) REFERENCES `assets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_transfers_from_employee` FOREIGN KEY (`from_employee_id`) REFERENCES `employees` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_transfers_requested_by` FOREIGN KEY (`requested_by_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_transfers_to_employee` FOREIGN KEY (`to_employee_id`) REFERENCES `employees` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `asset_units` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `asset_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `unit_code` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `serial_number` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('AVAILABLE','ASSIGNED','REPAIR','LOST','DAMAGED','RETIRED','DISPOSED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'AVAILABLE',
  `condition` enum('NEW','GOOD','FAIR','POOR') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'GOOD',
  `location_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `cellular_identities` json DEFAULT NULL,
  `device_id` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `encrypted_pc_password` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`) USING BTREE,
  UNIQUE KEY `uq_asset_units_unit_code` (`unit_code`) USING BTREE,
  UNIQUE KEY `uq_asset_units_serial_number` (`serial_number`) USING BTREE,
  KEY `idx_asset_units_asset_id` (`asset_id`) USING BTREE,
  KEY `idx_asset_units_status` (`status`) USING BTREE,
  KEY `idx_asset_units_condition` (`condition`) USING BTREE,
  KEY `idx_asset_units_location_id` (`location_id`) USING BTREE,
  CONSTRAINT `fk_asset_units_asset` FOREIGN KEY (`asset_id`) REFERENCES `assets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_units_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `assets` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetTag` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `kind` enum('HARDWARE','SOFTWARE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `organisation_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `category_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `manufacturer` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `model` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `serialNumber` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `purchaseDate` datetime DEFAULT NULL,
  `purchasePrice` decimal(12,2) DEFAULT NULL,
  `vendor_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `invoiceNumber` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `warrantyStart` datetime DEFAULT NULL,
  `warrantyExpiry` datetime DEFAULT NULL,
  `status` enum('AVAILABLE','ASSIGNED','REPAIR','LOST','DAMAGED','RETIRED','DISPOSED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'AVAILABLE',
  `condition` enum('NEW','GOOD','FAIR','POOR') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'GOOD',
  `location_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `quantity` int(11) NOT NULL DEFAULT '1',
  `quantityAssigned` int(11) NOT NULL DEFAULT '0',
  `reorder_level` int(11) DEFAULT NULL,
  `image_key` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `image_url` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tracking_mode` enum('INDIVIDUAL','QUANTITY') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'QUANTITY',
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `attachments` json DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_assets_assetTag` (`assetTag`),
  UNIQUE KEY `uq_assets_serialNumber` (`serialNumber`),
  KEY `idx_assets_kind` (`kind`),
  KEY `idx_assets_organisation_id` (`organisation_id`),
  KEY `idx_assets_category_id` (`category_id`),
  KEY `idx_assets_vendor_id` (`vendor_id`),
  KEY `idx_assets_status` (`status`),
  KEY `idx_assets_location_id` (`location_id`),
  KEY `idx_assets_tracking_mode` (`tracking_mode`),
  CONSTRAINT `fk_assets_category` FOREIGN KEY (`category_id`) REFERENCES `asset_categories` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_assets_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_assets_organisation` FOREIGN KEY (`organisation_id`) REFERENCES `organisations` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_assets_vendor` FOREIGN KEY (`vendor_id`) REFERENCES `vendors` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `action` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entity` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entityId` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `metadata` json DEFAULT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_logs_user_id` (`user_id`),
  KEY `idx_audit_logs_createdAt` (`createdAt`),
  KEY `idx_audit_logs_entity` (`entity`),
  KEY `idx_audit_logs_entityId` (`entityId`),
  CONSTRAINT `fk_audit_logs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `departments` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_departments_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `employees` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `employeeCode` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `avatarUrl` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `organisation_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `department_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `designation` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `manager_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `location_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('ACTIVE','ON_LEAVE','INACTIVE','EXITED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `joiningDate` datetime DEFAULT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_employees_employeeCode` (`employeeCode`),
  UNIQUE KEY `uq_employees_email` (`email`),
  KEY `idx_employees_organisation_id` (`organisation_id`),
  KEY `idx_employees_department_id` (`department_id`),
  KEY `idx_employees_manager_id` (`manager_id`),
  KEY `idx_employees_location_id` (`location_id`),
  KEY `idx_employees_status` (`status`),
  CONSTRAINT `fk_employees_department` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_employees_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_employees_manager` FOREIGN KEY (`manager_id`) REFERENCES `employees` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_employees_organisation` FOREIGN KEY (`organisation_id`) REFERENCES `organisations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `employees` (`id`, `employeeCode`, `name`, `email`, `phone`, `avatarUrl`, `organisation_id`, `department_id`, `designation`, `manager_id`, `location_id`, `status`, `joiningDate`, `createdAt`, `updatedAt`, `deletedAt`) VALUES
	('13cd1ba3-a069-4f6c-9bfe-abd68bb92e47', 'SPS-001', 'Mamta Rawat', 'sps-001@placeholder.local', NULL, NULL, '81bb96cf-c3cb-4fa8-a888-9dd7dcd9c5c7', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-09-04 11:07:04', '2026-09-25 11:40:23', NULL),
	('1c19fb97-8290-495d-8ec2-00dd31b2f30b', 'RIP-003', 'NEW JOINING', 'rip-003@placeholder.local', NULL, NULL, '5106be7e-2447-4d0c-901f-eb70952398c0', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-09-04 11:07:04', '2026-09-04 11:07:04', NULL),
	('23a9cf14-7411-4699-b4ed-c0b12a7a6684', 'RIP-001', 'DHAIRYA', 'rip-001@placeholder.local', NULL, NULL, '5106be7e-2447-4d0c-901f-eb70952398c0', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-09-04 11:07:04', '2026-09-04 11:07:04', NULL),
	('24a4f048-fa30-4400-b19c-1b4b183dc2e2', 'CM-002', 'Lakshay', 'cm-002@placeholder.local', NULL, NULL, '3e18c163-b629-4f15-a96e-c8eb37e5dbbc', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-09-04 11:07:04', '2026-09-04 11:07:04', NULL),
	('269c9d96-b869-408c-aefe-094d107d07f3', 'RL-004', 'Nitin', 'rl-004@placeholder.local', NULL, NULL, 'e5401c68-4f86-4439-a090-52502aa09948', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-09-04 11:07:04', '2026-09-04 11:07:04', NULL),
	('536fa6a9-a97b-4af1-926c-26e4158b42cf', 'RIP-004', 'Mamta', 'rip-004@placeholder.local', NULL, NULL, '5106be7e-2447-4d0c-901f-eb70952398c0', NULL, NULL, NULL, NULL, 'EXITED', NULL, '2026-09-04 11:07:04', '2026-09-25 09:31:36', NULL),
	('6a99ae14-4696-4410-875d-c34ad3efdc53', 'RL-003', 'DHRUV', 'dverma@rocklime.com', NULL, NULL, 'e5401c68-4f86-4439-a090-52502aa09948', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-09-04 11:07:04', '2026-09-22 10:29:01', NULL),
	('89f50d20-a6d0-4339-b679-e043f1c0f559', 'RL-002', 'Bhav Lamba', 'rl-002@placeholder.local', NULL, NULL, 'e5401c68-4f86-4439-a090-52502aa09948', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-09-04 11:07:04', '2026-09-04 11:07:04', NULL),
	('9240050a-1ced-43b5-bf42-92b99ffd6a12', 'RL-001', 'Sajjan Dangaura', 'rl-001@placeholder.local', NULL, NULL, 'e5401c68-4f86-4439-a090-52502aa09948', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-09-04 11:07:04', '2026-09-04 11:07:04', NULL),
	('9900f723-faf9-4eab-94a1-e7e8aef492e8', 'RIP-002', 'SARTHI', 'rip-002@placeholder.local', NULL, NULL, '5106be7e-2447-4d0c-901f-eb70952398c0', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-09-04 11:07:04', '2026-09-04 11:07:04', NULL),
	('a0029583-90c8-4cc5-94b6-e0868fa46fdf', 'RP-004', 'KRISHNA SINGH', 'rocklimedev@gmail.com', NULL, NULL, '5106be7e-2447-4d0c-901f-eb70952398c0', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-09-22 10:24:14', '2026-09-22 10:24:14', NULL),
	('a42f9024-e780-4494-919f-65ff2c5e5cd2', 'CM-001', 'PRIYA', 'cm-001@placeholder.local', NULL, NULL, '3e18c163-b629-4f15-a96e-c8eb37e5dbbc', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-09-04 11:07:04', '2026-09-04 11:07:04', NULL),
	('a5b2f1f2-49c1-4aae-a5b7-e4c97420cf5a', 'CM-004', 'NITISH', 'cm-004@placeholder.local', NULL, NULL, '3e18c163-b629-4f15-a96e-c8eb37e5dbbc', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-09-04 11:07:04', '2026-09-04 11:07:04', NULL),
	('a7fbe76e-d37c-46e6-bb5c-cbd83ee09fa4', 'CM-003', 'Hemant', 'cm-003@placeholder.local', NULL, NULL, '3e18c163-b629-4f15-a96e-c8eb37e5dbbc', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-09-04 11:07:04', '2026-09-04 11:07:04', NULL),
	('b8b131f5-d214-413c-9e17-6fde64e2c07a', 'EMP-PLACEHOLDER-01', 'PLACEHOLDER EMPLOYEE', 'placeholder@gmail.com', NULL, NULL, '5106be7e-2447-4d0c-901f-eb70952398c0', NULL, NULL, NULL, NULL, 'ACTIVE', NULL, '2026-10-06 06:01:19', '2026-10-06 06:01:19', NULL),
	('ef16e9d1-b169-456a-b77f-711846f9bbeb', 'CM-005', 'SHIV KUMAR', 'cm-005@placeholder.local', NULL, NULL, '3e18c163-b629-4f15-a96e-c8eb37e5dbbc', NULL, NULL, NULL, NULL, 'EXITED', NULL, '2026-09-04 11:07:04', '2026-09-22 10:33:18', NULL);

CREATE TABLE IF NOT EXISTS `inventory_history` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `asset_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `changeType` enum('RESTOCK','ASSIGNED','CONSUMED','RETURNED','ADJUSTMENT','WRITE_OFF') COLLATE utf8mb4_unicode_ci NOT NULL,
  `quantityDelta` int(11) NOT NULL,
  `quantity_after` int(11) NOT NULL,
  `quantity_assigned_after` int(11) NOT NULL,
  `performedBy` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reason` text COLLATE utf8mb4_unicode_ci,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) USING BTREE,
  KEY `idx_inventory_history_asset_id` (`asset_id`) USING BTREE,
  KEY `idx_inventory_history_changeType` (`changeType`) USING BTREE,
  KEY `idx_inventory_history_createdAt` (`createdAt`) USING BTREE,
  CONSTRAINT `fk_inventory_history_asset` FOREIGN KEY (`asset_id`) REFERENCES `assets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;



CREATE TABLE IF NOT EXISTS `locations` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `organisation_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_locations_name` (`name`),
  KEY `idx_locations_organisation_id` (`organisation_id`),
  CONSTRAINT `fk_locations_organisation` FOREIGN KEY (`organisation_id`) REFERENCES `organisations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `network_areas` (
  `map_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `parent_id` char(36) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `name` varchar(255) COLLATE utf8_unicode_ci NOT NULL,
  `payload` json NOT NULL,
  PRIMARY KEY (`map_id`,`id`),
  KEY `map_id` (`map_id`,`parent_id`),
  CONSTRAINT `network_areas_ibfk_1` FOREIGN KEY (`map_id`) REFERENCES `network_maps` (`id`),
  CONSTRAINT `network_areas_ibfk_2` FOREIGN KEY (`map_id`, `parent_id`) REFERENCES `network_areas` (`map_id`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;


CREATE TABLE IF NOT EXISTS `network_connections` (
  `map_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `source_device_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `source_port_id` char(36) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `target_device_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `target_port_id` char(36) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `cable_code` varchar(255) COLLATE utf8_unicode_ci NOT NULL,
  `kind` varchar(20) COLLATE utf8_unicode_ci NOT NULL,
  `payload` json NOT NULL,
  PRIMARY KEY (`map_id`,`id`),
  KEY `map_id` (`map_id`,`source_device_id`,`source_port_id`),
  KEY `map_id_2` (`map_id`,`target_device_id`,`target_port_id`),
  CONSTRAINT `network_connections_ibfk_1` FOREIGN KEY (`map_id`, `source_device_id`) REFERENCES `network_devices` (`map_id`, `id`),
  CONSTRAINT `network_connections_ibfk_2` FOREIGN KEY (`map_id`, `target_device_id`) REFERENCES `network_devices` (`map_id`, `id`),
  CONSTRAINT `network_connections_ibfk_3` FOREIGN KEY (`map_id`, `source_device_id`, `source_port_id`) REFERENCES `network_ports` (`map_id`, `device_id`, `id`),
  CONSTRAINT `network_connections_ibfk_4` FOREIGN KEY (`map_id`, `target_device_id`, `target_port_id`) REFERENCES `network_ports` (`map_id`, `device_id`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;


CREATE TABLE IF NOT EXISTS `network_devices` (
  `map_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `area_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `rack_id` char(36) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `name` varchar(255) COLLATE utf8_unicode_ci NOT NULL,
  `kind` varchar(20) COLLATE utf8_unicode_ci NOT NULL,
  `payload` json NOT NULL,
  PRIMARY KEY (`map_id`,`id`),
  KEY `map_id` (`map_id`,`area_id`),
  KEY `map_id_2` (`map_id`,`rack_id`),
  CONSTRAINT `network_devices_ibfk_1` FOREIGN KEY (`map_id`, `area_id`) REFERENCES `network_areas` (`map_id`, `id`),
  CONSTRAINT `network_devices_ibfk_2` FOREIGN KEY (`map_id`, `rack_id`) REFERENCES `network_racks` (`map_id`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;


CREATE TABLE IF NOT EXISTS `network_map_legacy_backups` (
  `map_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `revision` int(10) unsigned NOT NULL,
  `document` json NOT NULL,
  `backed_up_at` datetime NOT NULL,
  PRIMARY KEY (`map_id`,`revision`),
  CONSTRAINT `network_map_legacy_backups_ibfk_1` FOREIGN KEY (`map_id`) REFERENCES `network_maps` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;


CREATE TABLE IF NOT EXISTS `network_maps` (
  `id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `document` json NOT NULL,
  `revision` int(10) unsigned NOT NULL DEFAULT '1',
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;


CREATE TABLE IF NOT EXISTS `network_ports` (
  `map_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `device_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `label` varchar(100) COLLATE utf8_unicode_ci NOT NULL,
  `payload` json NOT NULL,
  PRIMARY KEY (`map_id`,`id`),
  UNIQUE KEY `port_device_id` (`map_id`,`device_id`,`id`),
  UNIQUE KEY `port_device_label` (`map_id`,`device_id`,`label`),
  CONSTRAINT `network_ports_ibfk_1` FOREIGN KEY (`map_id`, `device_id`) REFERENCES `network_devices` (`map_id`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;


CREATE TABLE IF NOT EXISTS `network_racks` (
  `map_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `area_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `name` varchar(255) COLLATE utf8_unicode_ci NOT NULL,
  `payload` json NOT NULL,
  PRIMARY KEY (`map_id`,`id`),
  KEY `map_id` (`map_id`,`area_id`),
  CONSTRAINT `network_racks_ibfk_1` FOREIGN KEY (`map_id`, `area_id`) REFERENCES `network_areas` (`map_id`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;


CREATE TABLE IF NOT EXISTS `organisations` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `code` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_organisations_name` (`name`),
  UNIQUE KEY `uq_organisations_code` (`code`),
  KEY `idx_organisations_isActive` (`isActive`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `organisations` (`id`, `name`, `code`, `description`, `isActive`, `createdAt`, `updatedAt`) VALUES
	('3e18c163-b629-4f15-a96e-c8eb37e5dbbc', 'Chhabra Marble', NULL, NULL, 1, '2026-09-04 11:04:45', '2026-09-04 11:04:45'),
	('5106be7e-2447-4d0c-901f-eb70952398c0', 'Rippotai', NULL, NULL, 1, '2026-09-04 11:04:45', '2026-09-04 11:04:45'),
	('81bb96cf-c3cb-4fa8-a888-9dd7dcd9c5c7', 'SP Syndicate', NULL, NULL, 1, '2026-09-04 11:04:45', '2026-09-04 11:04:45'),
	('e5401c68-4f86-4439-a090-52502aa09948', 'Rocklime', NULL, NULL, 1, '2026-09-04 11:04:45', '2026-09-04 11:04:45');

CREATE TABLE IF NOT EXISTS `permissions` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `key` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_permissions_key` (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `permissions` (`id`, `key`, `description`) VALUES
	('654c28fb-df1b-11f1-b38d-52540021303b', 'network.manage', 'View and edit the office network map'),
	('e390bad6-df3b-11f1-b38d-52540021303b', 'integrations:read', 'View integration health'),
	('e390d8f3-df3b-11f1-b38d-52540021303b', 'integrations:manage', 'Manage integration authentication and configuration'),
	('e390dbc7-df3b-11f1-b38d-52540021303b', 'communication:read', 'View employee communication accounts and plans'),
	('e390dcb1-df3b-11f1-b38d-52540021303b', 'communication:profiles:manage', 'Manage communication profiles'),
	('e390dd8c-df3b-11f1-b38d-52540021303b', 'communication:channels:manage', 'Synchronize channel directory'),
	('e390de59-df3b-11f1-b38d-52540021303b', 'communication:employees:provision', 'Provision employee communication identities'),
	('e390df8b-df3b-11f1-b38d-52540021303b', 'communication:employees:manage', 'Manage employee profiles, activation and membership'),
	('e4970b03-c913-11f1-924f-52540021303b', 'credentials.read', 'View employee credential metadata and usernames'),
	('e49726c9-c913-11f1-924f-52540021303b', 'credentials.manage', 'Create, edit and delete employee credentials'),
	('e4972b3f-c913-11f1-924f-52540021303b', 'credentials.reveal', 'Reveal employee credential passwords'),
	('e4972c1a-c913-11f1-924f-52540021303b', 'users.manage', 'Manage application users and role assignments'),
	('e4972c94-c913-11f1-924f-52540021303b', 'roles.manage', 'Manage role permissions'),
	('e4972d5d-c913-11f1-924f-52540021303b', 'assets:write', 'Upload and delete asset images through the CDN');

CREATE TABLE IF NOT EXISTS `role_permissions` (
  `role_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `permission_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`role_id`,`permission_id`),
  KEY `fk_role_permissions_permission` (`permission_id`),
  CONSTRAINT `fk_role_permissions_permission` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_role_permissions_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `role_permissions` (`role_id`, `permission_id`) VALUES
	('005b5fd2-b35a-11f1-b327-52540021303b', '654c28fb-df1b-11f1-b38d-52540021303b'),
	('005b5fd2-b35a-11f1-b327-52540021303b', 'e390bad6-df3b-11f1-b38d-52540021303b'),
	('005b5fd2-b35a-11f1-b327-52540021303b', 'e390d8f3-df3b-11f1-b38d-52540021303b'),
	('005b5fd2-b35a-11f1-b327-52540021303b', 'e390dbc7-df3b-11f1-b38d-52540021303b'),
	('005b5fd2-b35a-11f1-b327-52540021303b', 'e390dcb1-df3b-11f1-b38d-52540021303b'),
	('005b5fd2-b35a-11f1-b327-52540021303b', 'e390dd8c-df3b-11f1-b38d-52540021303b'),
	('005b5fd2-b35a-11f1-b327-52540021303b', 'e390de59-df3b-11f1-b38d-52540021303b'),
	('005b5fd2-b35a-11f1-b327-52540021303b', 'e390df8b-df3b-11f1-b38d-52540021303b'),
	('005b5fd2-b35a-11f1-b327-52540021303b', 'e4970b03-c913-11f1-924f-52540021303b'),
	('005b5fd2-b35a-11f1-b327-52540021303b', 'e49726c9-c913-11f1-924f-52540021303b'),
	('005b5fd2-b35a-11f1-b327-52540021303b', 'e4972b3f-c913-11f1-924f-52540021303b'),
	('005b5fd2-b35a-11f1-b327-52540021303b', 'e4972c1a-c913-11f1-924f-52540021303b'),
	('005b5fd2-b35a-11f1-b327-52540021303b', 'e4972c94-c913-11f1-924f-52540021303b'),
	('005b5fd2-b35a-11f1-b327-52540021303b', 'e4972d5d-c913-11f1-924f-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', '654c28fb-df1b-11f1-b38d-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'e390bad6-df3b-11f1-b38d-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'e390d8f3-df3b-11f1-b38d-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'e390dbc7-df3b-11f1-b38d-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'e390dcb1-df3b-11f1-b38d-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'e390dd8c-df3b-11f1-b38d-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'e390de59-df3b-11f1-b38d-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'e390df8b-df3b-11f1-b38d-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'e4970b03-c913-11f1-924f-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'e49726c9-c913-11f1-924f-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'e4972b3f-c913-11f1-924f-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'e4972c1a-c913-11f1-924f-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'e4972c94-c913-11f1-924f-52540021303b'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'e4972d5d-c913-11f1-924f-52540021303b'),
	('2d8d2941-a826-11f1-b0a5-52540021303b', 'e4972d5d-c913-11f1-924f-52540021303b'),
	('2d8d2ac3-a826-11f1-b0a5-52540021303b', 'e4972d5d-c913-11f1-924f-52540021303b'),
	('2d8d2c8a-a826-11f1-b0a5-52540021303b', '654c28fb-df1b-11f1-b38d-52540021303b'),
	('2d8d2c8a-a826-11f1-b0a5-52540021303b', 'e4972d5d-c913-11f1-924f-52540021303b');

CREATE TABLE IF NOT EXISTS `roles` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_roles_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `roles` (`id`, `name`, `description`) VALUES
	('005b5fd2-b35a-11f1-b327-52540021303b', 'developer', 'Developer with access to development, configuration and technical system functions'),
	('2d8d1ff2-a826-11f1-b0a5-52540021303b', 'admin', 'Full system administrator with unrestricted access'),
	('2d8d2941-a826-11f1-b0a5-52540021303b', 'manager', 'Manager with access to manage teams, projects and operations'),
	('2d8d2ac3-a826-11f1-b0a5-52540021303b', 'site_supervisor', 'Site supervisor responsible for site operations and execution'),
	('2d8d2b9b-a826-11f1-b0a5-52540021303b', 'designer', 'Design team member responsible for design and documentation'),
	('2d8d2c11-a826-11f1-b0a5-52540021303b', 'accounts', 'Accounts and finance team member'),
	('2d8d2c8a-a826-11f1-b0a5-52540021303b', 'inventory_manager', 'Manages inventory, materials and asset movement'),
	('2d8d2cfa-a826-11f1-b0a5-52540021303b', 'employee', 'Standard employee with basic system access');

CREATE TABLE IF NOT EXISTS `software_assignments` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `software_asset_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `system_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('ACTIVE','RETURNED','REVOKED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `assigned_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ended_at` datetime DEFAULT NULL,
  `assigned_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`) USING BTREE,
  KEY `idx_software_assignments_software_asset_id` (`software_asset_id`) USING BTREE,
  KEY `idx_software_assignments_system_id` (`system_id`) USING BTREE,
  KEY `idx_software_assignments_status` (`status`) USING BTREE,
  KEY `idx_software_assignments_assigned_by` (`assigned_by`) USING BTREE,
  CONSTRAINT `fk_software_assignments_software_asset` FOREIGN KEY (`software_asset_id`) REFERENCES `assets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_software_assignments_system` FOREIGN KEY (`system_id`) REFERENCES `systems` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `software_details` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `asset_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `parent_software_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `usage` enum('IN_USE','NOT_IN_USE','OCCASIONAL','TRIAL','BLOCKED','UNKNOWN') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'UNKNOWN',
  `subscription_type` enum('OPEN_SOURCE','FREE','SUBSCRIPTION','PERPETUAL','TRIAL','COMPANY_LICENSE','UNKNOWN') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'UNKNOWN',
  `warranty_applicable` tinyint(1) NOT NULL DEFAULT '0',
  `version` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `edition` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `publisher` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) USING BTREE,
  UNIQUE KEY `uq_software_details_asset_id` (`asset_id`) USING BTREE,
  KEY `idx_software_details_parent_software_id` (`parent_software_id`) USING BTREE,
  KEY `idx_software_details_usage` (`usage`) USING BTREE,
  KEY `idx_software_details_subscription_type` (`subscription_type`) USING BTREE,
  CONSTRAINT `fk_software_details_asset` FOREIGN KEY (`asset_id`) REFERENCES `assets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_software_details_parent_software` FOREIGN KEY (`parent_software_id`) REFERENCES `assets` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `software_license_assignments` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `asset_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `license_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `system_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `installation_status` enum('INSTALLED','NOT_INSTALLED','UNINSTALLED','BLOCKED','UNKNOWN') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'INSTALLED',
  `assignment_status` enum('ACTIVE','REMOVED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `version` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `installed_at` datetime DEFAULT NULL,
  `removed_at` datetime DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) USING BTREE,
  KEY `idx_software_license_assignments_asset_id` (`asset_id`) USING BTREE,
  KEY `idx_software_license_assignments_license_id` (`license_id`) USING BTREE,
  KEY `idx_software_license_assignments_system_id` (`system_id`) USING BTREE,
  KEY `idx_software_license_assignments_installation_status` (`installation_status`) USING BTREE,
  KEY `idx_software_license_assignments_assignment_status` (`assignment_status`) USING BTREE,
  CONSTRAINT `fk_software_license_assignments_asset` FOREIGN KEY (`asset_id`) REFERENCES `assets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_software_license_assignments_license` FOREIGN KEY (`license_id`) REFERENCES `software_licenses` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_software_license_assignments_system` FOREIGN KEY (`system_id`) REFERENCES `systems` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `software_licenses` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `asset_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `vendor` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `licenseType` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `licenseReference` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `totalSeats` int(11) NOT NULL DEFAULT '1',
  `assignedSeats` int(11) NOT NULL DEFAULT '0',
  `purchaseDate` datetime DEFAULT NULL,
  `expiryDate` datetime DEFAULT NULL,
  `renewalDate` datetime DEFAULT NULL,
  `cost` decimal(12,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_software_licenses_asset_id` (`asset_id`),
  KEY `idx_software_licenses_licenseReference` (`licenseReference`),
  KEY `idx_software_licenses_expiryDate` (`expiryDate`),
  KEY `idx_software_licenses_vendor` (`vendor`),
  CONSTRAINT `fk_software_licenses_asset` FOREIGN KEY (`asset_id`) REFERENCES `assets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `system_specs` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `system_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `processor` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ram` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `local_storage` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `graphics_card` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `motherboard` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `power_supply` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `monitor` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `monitor_size` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `operating_system` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `os_version` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cloud_storage` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cloud_storage_email` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cloud_storage_password` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mac_address` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ip_address` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) USING BTREE,
  UNIQUE KEY `uq_system_specs_system_id` (`system_id`) USING BTREE,
  KEY `idx_system_specs_system_id` (`system_id`) USING BTREE,
  CONSTRAINT `fk_system_specs_system` FOREIGN KEY (`system_id`) REFERENCES `systems` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `systems` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `systemTag` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `employee_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `organisation_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `category_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `computerParts` text COLLATE utf8mb4_unicode_ci,
  `accessories` text COLLATE utf8mb4_unicode_ci,
  `attachments` json DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_systems_systemTag` (`systemTag`),
  KEY `idx_systems_employee_id` (`employee_id`),
  KEY `idx_systems_organisation_id` (`organisation_id`) USING BTREE,
  KEY `idx_systems_category` (`category_id`),
  CONSTRAINT `fk_systems_category` FOREIGN KEY (`category_id`) REFERENCES `asset_categories` (`id`),
  CONSTRAINT `fk_systems_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_systems_organisation` FOREIGN KEY (`organisation_id`) REFERENCES `organisations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `users` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `passwordHash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `role_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('ACTIVE','DISABLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `employee_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_employee_id` (`employee_id`),
  KEY `idx_users_role_id` (`role_id`),
  KEY `idx_users_employee_id` (`employee_id`),
  CONSTRAINT `fk_users_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_users_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `users` (`id`, `name`, `email`, `passwordHash`, `role_id`, `status`, `employee_id`, `createdAt`, `updatedAt`) VALUES
	('2d9c9f2b-a826-11f1-b0a5-52540021303b', 'Bhav Lamba', 'bhav.lamba@rocklime.com', '$2b$10$/jveRMgFtIooiHNrgdZvD.7K4NfT5KuH1can0qxkaXuHj8DRekFRq', '2d8d1ff2-a826-11f1-b0a5-52540021303b', 'ACTIVE', '89f50d20-a6d0-4339-b679-e043f1c0f559', '2026-09-04 11:32:15', '2026-11-11 09:55:25'),
	('5ee872f3-a316-4de6-a55e-959a762f2327', 'Dhruv Verma', 'dverma@rocklime.com', '$2b$10$rLCS.g1mh5hYAIgZJ21j9.OXhrZjdhoUhkeyJKKypgd3FPevN078C', '005b5fd2-b35a-11f1-b327-52540021303b', 'ACTIVE', '6a99ae14-4696-4410-875d-c34ad3efdc53', '2025-10-13 10:44:07', '2026-11-11 09:54:15'),
	('e0166f32-b57d-11f1-b327-52540021303b', 'Sajjan Dangaura', 'sdagaura@rocklime.com', '$2a$12$425xI7s3xVTkbjztEvMXW.Faio.OWtzhc3T.EZhOwaJqEClRr8DV2', '2d8d2c8a-a826-11f1-b0a5-52540021303b', 'ACTIVE', '9240050a-1ced-43b5-bf42-92b99ffd6a12', '2026-09-21 11:02:46', '2026-11-11 09:54:38');

CREATE TABLE IF NOT EXISTS `vendors` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_vendors_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


/*!40103 SET TIME_ZONE=IFNULL(@OLD_TIME_ZONE, 'system') */;
/*!40101 SET SQL_MODE=IFNULL(@OLD_SQL_MODE, '') */;
/*!40014 SET FOREIGN_KEY_CHECKS=IFNULL(@OLD_FOREIGN_KEY_CHECKS, 1) */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40111 SET SQL_NOTES=IFNULL(@OLD_SQL_NOTES, 1) */;
