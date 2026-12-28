-- Handover and return forms, IT requests, and the Employee role.
-- Additive and safe to run again, with the mysql client or scripts/migrate-requests.cjs.
-- Run after 013.
CREATE TABLE IF NOT EXISTS custody_forms (
  id CHAR(36) COLLATE utf8mb4_unicode_ci NOT NULL PRIMARY KEY,
  number INT NOT NULL AUTO_INCREMENT UNIQUE,
  kind ENUM('HANDOVER','RETURN') NOT NULL,
  employee_id CHAR(36) COLLATE utf8mb4_unicode_ci NULL,
  person JSON NOT NULL,
  items JSON NOT NULL,
  by_name VARCHAR(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  by_title VARCHAR(255) COLLATE utf8mb4_unicode_ci NULL,
  created_by CHAR(36) COLLATE utf8mb4_unicode_ci NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_custody_forms_employee (employee_id),
  CONSTRAINT fk_custody_forms_employee FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS it_requests (
  id CHAR(36) COLLATE utf8mb4_unicode_ci NOT NULL PRIMARY KEY,
  number INT NOT NULL AUTO_INCREMENT UNIQUE,
  kind ENUM('PROBLEM','EQUIPMENT','ACCESS','OTHER') NOT NULL,
  title VARCHAR(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  details TEXT COLLATE utf8mb4_unicode_ci NULL,
  asset_unit_id CHAR(36) COLLATE utf8mb4_unicode_ci NULL,
  photo_key VARCHAR(500) NULL, photo_url VARCHAR(1000) NULL,
  status ENUM('OPEN','SOLVED','DISSOLVED') NOT NULL DEFAULT 'OPEN',
  raised_by CHAR(36) COLLATE utf8mb4_unicode_ci NULL,
  raised_by_name VARCHAR(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  employee_id CHAR(36) COLLATE utf8mb4_unicode_ci NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_by CHAR(36) COLLATE utf8mb4_unicode_ci NULL,
  closed_by_name VARCHAR(255) COLLATE utf8mb4_unicode_ci NULL,
  closed_at DATETIME NULL,
  comment TEXT COLLATE utf8mb4_unicode_ci NULL,
  proof_key VARCHAR(500) NULL, proof_url VARCHAR(1000) NULL,
  KEY idx_it_requests_status (status, createdAt),
  KEY idx_it_requests_raised_by (raised_by),
  CONSTRAINT fk_it_requests_unit FOREIGN KEY (asset_unit_id) REFERENCES asset_units (id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_it_requests_employee FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO permissions (id, `key`, description)
  SELECT UUID(), 'requests.manage', 'See every request, and solve or dissolve it'
  FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE `key`='requests.manage');

INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r JOIN permissions p ON p.`key`='requests.manage'
  WHERE LOWER(TRIM(r.name)) IN ('admin','developer')
    AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id=r.id AND x.permission_id=p.id);

INSERT INTO roles (id, name, description)
  SELECT UUID(), 'employee', 'Sees their own equipment and raises requests'
  FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM roles WHERE LOWER(TRIM(name)) = 'employee');
