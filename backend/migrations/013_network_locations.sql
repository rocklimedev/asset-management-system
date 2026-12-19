-- MySQL 8.0.21+ . Run once in the application's database after 010 and the office seed.
-- Execute the whole file in one session. Stop on errors. Repeat runs preserve edits.
-- No changes to diagram areas, equipment, ports, credentials or cabling.
CREATE TABLE IF NOT EXISTS network_location_backups (
  map_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  revision INT UNSIGNED NOT NULL,
  document JSON NOT NULL,
  backed_up_at DATETIME NOT NULL
) ENGINE=InnoDB;

-- These projections always reflect the saved map, including after a topology rebuild.
CREATE OR REPLACE VIEW network_space_paths AS
SELECT m.id AS map_id, a.id AS address_id, a.title AS address_name,
       b.id AS area_id, b.title AS area_name, s.id AS space_id, s.title AS space_name
FROM network_maps m
JOIN JSON_TABLE(m.document, '$.locations.addresses[*]' COLUMNS (
  id CHAR(36) PATH '$.id', title VARCHAR(255) PATH '$.name')) a ON TRUE
JOIN JSON_TABLE(m.document, '$.locations.areas[*]' COLUMNS (
  id CHAR(36) PATH '$.id', title VARCHAR(255) PATH '$.name', parent_id CHAR(36) PATH '$.parentId')) b ON b.parent_id = a.id
JOIN JSON_TABLE(m.document, '$.locations.spaces[*]' COLUMNS (
  id CHAR(36) PATH '$.id', title VARCHAR(255) PATH '$.name', parent_id CHAR(36) PATH '$.parentId')) s ON s.parent_id = b.id;

CREATE OR REPLACE VIEW network_entity_locations AS
SELECT m.id AS map_id, e.entity_type, e.entity_id, e.owner_id,
       p.space_id, IF(p.space_id IS NULL, 'unplaced', IF(p.needs_review, 'review', 'confirmed')) AS placement_status
FROM network_maps m
JOIN (
  SELECT map_id, 'device' AS entity_type, id AS entity_id, COALESCE(rack_id,id) AS owner_id FROM network_devices
  UNION ALL
  SELECT map_id, 'rack', id, id FROM network_racks
) e ON e.map_id = m.id
LEFT JOIN JSON_TABLE(m.document, '$.locations.placements[*]' COLUMNS (
  entity_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PATH '$.entityId',
  space_id CHAR(36) PATH '$.spaceId', needs_review TINYINT PATH '$.review' DEFAULT '0' ON EMPTY
)) p ON p.entity_id = e.owner_id;

-- Complete workbook paths only. Matching names under different parents remain distinct.
SET @directory = '{
  "addresses": [
    {
      "id": "5c27bab4-80eb-5910-b6e0-a0d75d7e6e27",
      "name": "487/65",
      "parentId": null
    },
    {
      "id": "a028c0f3-988f-50d0-9205-7ba5dcfb8c20",
      "name": "487/64",
      "parentId": null
    }
  ],
  "areas": [
    {
      "id": "99502bbe-b5a1-5e31-b50f-5f2439795e6d",
      "name": "Ground Floor",
      "parentId": "5c27bab4-80eb-5910-b6e0-a0d75d7e6e27"
    },
    {
      "id": "d0dccdbe-acee-552c-846b-a3f1f869ef04",
      "name": "Upper Ground",
      "parentId": "5c27bab4-80eb-5910-b6e0-a0d75d7e6e27"
    },
    {
      "id": "369046cc-1ba9-54ec-aa8a-069118fc773a",
      "name": "Basement",
      "parentId": "5c27bab4-80eb-5910-b6e0-a0d75d7e6e27"
    },
    {
      "id": "7a97e3ed-be94-5cb7-a21f-7b659fd25dcc",
      "name": "1st Floor",
      "parentId": "5c27bab4-80eb-5910-b6e0-a0d75d7e6e27"
    },
    {
      "id": "6d1fce58-c660-52d9-a5c0-54961b2a683c",
      "name": "2nd Floor",
      "parentId": "5c27bab4-80eb-5910-b6e0-a0d75d7e6e27"
    },
    {
      "id": "2d8305c7-c886-5be5-b344-e34f1456160a",
      "name": "Ground Floor",
      "parentId": "a028c0f3-988f-50d0-9205-7ba5dcfb8c20"
    },
    {
      "id": "f68834cd-9c27-5b6d-a393-b4947480b5fa",
      "name": "1st Floor",
      "parentId": "a028c0f3-988f-50d0-9205-7ba5dcfb8c20"
    }
  ],
  "spaces": [
    {
      "id": "3f86f751-0817-5b49-814e-a172c29e1c54",
      "name": "Colston Area",
      "parentId": "99502bbe-b5a1-5e31-b50f-5f2439795e6d"
    },
    {
      "id": "ef016cc1-4dc5-5a16-9955-0a37c1866665",
      "name": "Sumit Sir Office",
      "parentId": "d0dccdbe-acee-552c-846b-a3f1f869ef04"
    },
    {
      "id": "95b927de-95b2-57f3-aadf-a61d0530dd0c",
      "name": "Upper Ground Rack",
      "parentId": "d0dccdbe-acee-552c-846b-a3f1f869ef04"
    },
    {
      "id": "c3e7dd40-a234-5388-b377-0c32a86c611d",
      "name": "Upper Ground",
      "parentId": "d0dccdbe-acee-552c-846b-a3f1f869ef04"
    },
    {
      "id": "8ddb7778-e0c0-586d-b387-bce458f17503",
      "name": "Upper Ground",
      "parentId": "369046cc-1ba9-54ec-aa8a-069118fc773a"
    },
    {
      "id": "bb5f2921-0964-5e19-89e4-b39e7cb2ede7",
      "name": "GROHE PREMIUM",
      "parentId": "d0dccdbe-acee-552c-846b-a3f1f869ef04"
    },
    {
      "id": "2103b811-b180-5697-87e6-781f511c9a3a",
      "name": "SAGAR SIR OFFICE",
      "parentId": "d0dccdbe-acee-552c-846b-a3f1f869ef04"
    },
    {
      "id": "b5cc2588-3b3d-54ac-9bc7-d28bfa77f517",
      "name": "TILES AREA",
      "parentId": "7a97e3ed-be94-5cb7-a21f-7b659fd25dcc"
    },
    {
      "id": "22e104a6-47ca-5834-b970-84093bf54bc4",
      "name": "AJAY SIR OFFICE",
      "parentId": "369046cc-1ba9-54ec-aa8a-069118fc773a"
    },
    {
      "id": "9f605003-2383-520f-9ca6-6b31ecd89812",
      "name": "STIRE AERA",
      "parentId": "7a97e3ed-be94-5cb7-a21f-7b659fd25dcc"
    },
    {
      "id": "b9bb9174-077a-538e-896e-eb6ae421f734",
      "name": "Nexion Area",
      "parentId": "7a97e3ed-be94-5cb7-a21f-7b659fd25dcc"
    },
    {
      "id": "d07a42b5-cfa6-5426-837f-5abf99082838",
      "name": "Main Entry Gate",
      "parentId": "99502bbe-b5a1-5e31-b50f-5f2439795e6d"
    },
    {
      "id": "74357340-f898-57a9-8d34-80938d4b955b",
      "name": "STIRE AREA CAMRA",
      "parentId": "6d1fce58-c660-52d9-a5c0-54961b2a683c"
    },
    {
      "id": "34d1467c-0f0e-5149-8693-dc4a05b388f7",
      "name": "1st Floor",
      "parentId": "d0dccdbe-acee-552c-846b-a3f1f869ef04"
    },
    {
      "id": "af3f1014-da1d-5077-8bce-c83974615e9c",
      "name": "CM COUNTER",
      "parentId": "7a97e3ed-be94-5cb7-a21f-7b659fd25dcc"
    },
    {
      "id": "872259c3-aac7-543c-be85-dcff4b56663f",
      "name": "COUNTER AREA",
      "parentId": "2d8305c7-c886-5be5-b344-e34f1456160a"
    },
    {
      "id": "1480963d-9784-5613-815c-f04fd92145e0",
      "name": "STORAGE GODOWN",
      "parentId": "2d8305c7-c886-5be5-b344-e34f1456160a"
    },
    {
      "id": "f2d45f3f-4d7b-5b9f-8046-d7de5fb5debf",
      "name": "COUNTER AREA",
      "parentId": "f68834cd-9c27-5b6d-a393-b4947480b5fa"
    },
    {
      "id": "b75c3c22-ae45-5d67-b2fc-38335497cdab",
      "name": "WiFi",
      "parentId": "d0dccdbe-acee-552c-846b-a3f1f869ef04"
    }
  ],
  "placements": []
}';
SET @candidates = '[
  {
    "entityId": "5d7c9bbb-6db0-5cc5-a0a7-23b2478ded66",
    "code": "MECAM1",
    "spaceId": "3f86f751-0817-5b49-814e-a172c29e1c54"
  },
  {
    "entityId": "aa869dfc-0387-5a28-aeff-d2a9fb3a4a78",
    "code": "CCAM1",
    "spaceId": "3f86f751-0817-5b49-814e-a172c29e1c54"
  },
  {
    "entityId": "fb082eda-97e5-5c76-b3a6-1d28e39894c1",
    "code": "CCAM2",
    "spaceId": "3f86f751-0817-5b49-814e-a172c29e1c54"
  },
  {
    "entityId": "28ac1f18-d783-5924-9773-b71382586793",
    "code": "CCAM3",
    "spaceId": "3f86f751-0817-5b49-814e-a172c29e1c54"
  },
  {
    "entityId": "ec71b6cc-daed-59b7-a87e-2cd61913baec",
    "code": "CCAM4",
    "spaceId": "3f86f751-0817-5b49-814e-a172c29e1c54"
  },
  {
    "entityId": "0aaaba1e-6c39-538d-820e-ae8debb876da",
    "code": "CCAM5",
    "spaceId": "3f86f751-0817-5b49-814e-a172c29e1c54"
  },
  {
    "entityId": "817dfc9e-26d6-5529-877a-8bb48a0506ab",
    "code": "CCAM6",
    "spaceId": "3f86f751-0817-5b49-814e-a172c29e1c54"
  },
  {
    "entityId": "5267480c-0aef-5975-aeda-db394ed6a43c",
    "code": "SCCAM1",
    "spaceId": "ef016cc1-4dc5-5a16-9955-0a37c1866665"
  },
  {
    "entityId": "2f742d0f-f35d-5e46-a3db-8dbdc378ca81",
    "code": "NETL",
    "spaceId": "c3e7dd40-a234-5388-b377-0c32a86c611d"
  },
  {
    "entityId": "a149dfaa-ea8e-544a-ac2c-2dde23e547b5",
    "code": "DSUPL",
    "spaceId": "8ddb7778-e0c0-586d-b387-bce458f17503"
  },
  {
    "entityId": "a3b9cb5c-f623-5c5d-8820-a1bcf8c188b8",
    "code": "GSUPL",
    "spaceId": "bb5f2921-0964-5e19-89e4-b39e7cb2ede7"
  },
  {
    "entityId": "3f00a7d8-cf14-529b-b7fe-662755364b63",
    "code": "AJOF",
    "spaceId": "22e104a6-47ca-5834-b970-84093bf54bc4"
  },
  {
    "entityId": "715e6a9c-3fd6-5b27-9eca-77990153aa6a",
    "code": "NETG2",
    "spaceId": "22e104a6-47ca-5834-b970-84093bf54bc4"
  },
  {
    "entityId": "e84e640d-b5a0-57a4-a9db-e90d321df3e8",
    "code": "FFENCAM1",
    "spaceId": "b5cc2588-3b3d-54ac-9bc7-d28bfa77f517"
  },
  {
    "entityId": "d89a43c2-d853-5377-8955-e820c34d2cd0",
    "code": "FTSACAM2",
    "spaceId": "b5cc2588-3b3d-54ac-9bc7-d28bfa77f517"
  },
  {
    "entityId": "2a10cce7-85f5-5343-94ed-688cd562261d",
    "code": "FFSACAM3",
    "spaceId": "9f605003-2383-520f-9ca6-6b31ecd89812"
  },
  {
    "entityId": "14b8bf5b-920d-578a-ad0e-70a023d7df93",
    "code": "FNTACAM4",
    "spaceId": "b9bb9174-077a-538e-896e-eb6ae421f734"
  },
  {
    "entityId": "58fe0a94-a04b-541e-bea5-5b1a42633dc1",
    "code": "MECAM2",
    "spaceId": "d07a42b5-cfa6-5426-837f-5abf99082838"
  },
  {
    "entityId": "be7a6a02-0980-54fc-b26e-fd8fb665da73",
    "code": "SFSACAM6",
    "spaceId": "74357340-f898-57a9-8d34-80938d4b955b"
  },
  {
    "entityId": "22c8de4c-d9e4-5d9e-8c21-57cda1790173",
    "code": "CMCACAM3",
    "spaceId": "872259c3-aac7-543c-be85-dcff4b56663f"
  },
  {
    "entityId": "0f177ace-1cb2-5668-bd15-47e57d60cc99",
    "code": "SGCAM5",
    "spaceId": "1480963d-9784-5613-815c-f04fd92145e0"
  },
  {
    "entityId": "6bcc8215-9153-5340-b94f-8bd6432915ff",
    "code": "ACOACAM1",
    "spaceId": "22e104a6-47ca-5834-b970-84093bf54bc4"
  },
  {
    "entityId": "abbfc726-54e4-553b-aa1a-a00bff9db1c7",
    "code": "TV",
    "spaceId": "22e104a6-47ca-5834-b970-84093bf54bc4"
  }
]';
SET @office = '03d31af1-259d-5833-9e0b-1c6da97b2fd7';
START TRANSACTION;
SET @before_doc = NULL, @before_revision = NULL;
SELECT document, revision INTO @before_doc, @before_revision
FROM network_maps WHERE id = @office FOR UPDATE;
SET @apply_locations = IFNULL(JSON_EXTRACT(@before_doc,'$.version') = 2
  AND JSON_CONTAINS_PATH(@before_doc,'one','$.locations') = 0, 0);

-- Match both UUID and unique wire code on the locked live document. Never guess from row order.
SELECT JSON_ARRAYAGG(JSON_OBJECT('entityId', c.entity_id, 'spaceId', c.space_id,
  'review', JSON_EXTRACT('true','$'))) INTO @matched
FROM JSON_TABLE(@candidates, '$[*]' COLUMNS (
  entity_id CHAR(36) PATH '$.entityId', wire VARCHAR(255) PATH '$.code', space_id CHAR(36) PATH '$.spaceId'
)) c JOIN (
  SELECT UPPER(TRIM(d.wire)) AS wire, MIN(d.entity_id) AS entity_id
  FROM JSON_TABLE(COALESCE(@before_doc, '{}'), '$.devices[*]' COLUMNS (
    entity_id CHAR(36) PATH '$.id', wire VARCHAR(255) PATH '$.code', rack_id CHAR(36) PATH '$.rackId'
  )) d GROUP BY UPPER(TRIM(d.wire)) HAVING COUNT(*) = 1 AND COUNT(d.rack_id) = 0
) live ON live.entity_id = c.entity_id AND live.wire = UPPER(TRIM(c.wire));

INSERT INTO network_location_backups (map_id, revision, document, backed_up_at)
SELECT id, revision, document, NOW() FROM network_maps WHERE id = @office AND @apply_locations = 1
ON DUPLICATE KEY UPDATE map_id = network_location_backups.map_id;
UPDATE network_maps m JOIN network_location_backups b ON b.map_id = m.id
SET m.document = JSON_SET(m.document, '$.locations',
    JSON_SET(@directory, '$.placements', JSON_EXTRACT(COALESCE(@matched,'[]'), '$'))),
    m.revision = m.revision + 1, m.updatedAt = NOW()
WHERE m.id = @office AND @apply_locations = 1 AND b.revision = @before_revision
  AND m.revision = @before_revision AND b.document = m.document;
SET @changed = ROW_COUNT();
COMMIT;

SELECT CASE WHEN @changed = 1 THEN 'Migrated'
  WHEN @before_doc IS NULL THEN 'Office map missing'
  WHEN JSON_CONTAINS_PATH(@before_doc,'one','$.locations') THEN 'Already configured'
  ELSE 'Skipped - verify map version and backup' END AS migration_result;
SELECT COUNT(*) AS space_count FROM network_space_paths WHERE map_id = @office;
SELECT entity_type, placement_status, COUNT(*) AS records_count FROM network_entity_locations
WHERE map_id = @office GROUP BY entity_type, placement_status;
