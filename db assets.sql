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

/*!40103 SET TIME_ZONE=IFNULL(@OLD_TIME_ZONE, 'system') */;
/*!40101 SET SQL_MODE=IFNULL(@OLD_SQL_MODE, '') */;
/*!40014 SET FOREIGN_KEY_CHECKS=IFNULL(@OLD_FOREIGN_KEY_CHECKS, 1) */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40111 SET SQL_NOTES=IFNULL(@OLD_SQL_NOTES, 1) */;
