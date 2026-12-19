# Network locations

## Run migration 013

The target is the existing version 2 office network on MySQL 8.0.21 or later. The operator needs CREATE TABLE, CREATE VIEW, DROP for replacing views, SELECT, INSERT and UPDATE. This script does not provision an empty application. The office map and its topology tables must already exist.

1. Back up the application database. Finish open network edits and close old Network tabs. Pause network edits until the new backend and frontend are deployed.
2. Select the app database in your SQL client. Run migrations/013_network_locations.sql in one session with stop-on-error enabled. Do not import db.sql over a running database.
3. Check the final result sets. Migrated means a revision was added. Already configured means the directory was preserved. For a missing map or skipped result, check the selected database, office UUID, existing backup and document version before trying again. A retry after successful installation refreshes the view definitions and preserves location edits.
4. Open Network → Locations. The supplied snapshot produces two addresses, seven address-specific areas and 19 spaces. On Network Map, select Needs review and inspect the suggested devices. Select a device and use Confirm location, choose a different path and Set location, or Clear location. The 23 suggestions are tentative. Check the office endpoint and ambiguous store names first.
5. Use Needs location to place the seven racks and 21 other standalone devices. Seven mounted devices inherit their rack, so the SQL view initially reports 28 devices and seven racks unplaced. The counts depend on the actual database. Ports follow their device. A cable appears for either endpoint. Check the path at both ends before changing a connection.
6. Reload after saving a placement. Confirm its path in the inspector and the views below. Export the updated network JSON for an additional copy.

## Data model

The canonical directory is network_maps.document.locations. A placement connects a rack or standalone device UUID to a space UUID. Mounted devices inherit the rack placement. Detaching preserves the last location. Selecting a new rack changes the device's effective location. The hierarchy uses existing revision checks, validation, audit, autosave and JSON export. Imports of older maps retain the directory and matching owner IDs. The API rejects direct saves that omit an existing directory.

The original 49 diagram areas remain map zones. They still control canvas layout and rack grouping. The migration preserves all coordinates, identities, 51 devices, 61 ports, 50 connections and seven racks. Neither the employee directory nor inventory locations change in this release. The SQL views derive location data from the saved map, so rebuilding the topology tables does not delete location assignments.

```sql
SELECT e.entity_type, e.entity_id, e.placement_status,
       s.address_name, s.area_name, s.space_name
FROM network_entity_locations e
LEFT JOIN network_space_paths s ON e.map_id=s.map_id AND e.space_id=s.space_id
WHERE e.map_id='03d31af1-259d-5833-9e0b-1c6da97b2fd7'
ORDER BY s.address_name, s.area_name, s.space_name, e.entity_type;
```

## Source handling

Complete ALL AREA rows contributed paths. No blank address was filled down. The SQL checks the live map for the supplied device UUID, a unique matching wire code and no rack before suggesting a placement. Duplicate codes, unmatched uplinks and incomplete paths do not produce automatic placements. Office seat codes are excluded because the sheet marks 12 active seats while the map label says 14. Reconcile the outlet list before adding seats.

## Recovery

The script creates network_location_backups and saves the complete original map before changing it. DDL is separate from the data transaction. If installation fails, roll back any open transaction before reconnecting. Keep the backup and existing network tables. For application rollback, stop writes, export the current map and compare its revision with the backup. Restore the pre-migration document only if no subsequent edits exist. Increment the current revision on restore. If users have already edited the network, reconcile those edits on a staging copy first. Never copy an older document over newer cabling or placement changes.

## Repeatable checks

Run from the repository root after building the backend. The optional rehearsal requires Docker with a local mysql:8.0 image. It uses no application credentials, mounts or published ports. It reads the supplied export as JSON payloads and never executes its SQL.

```powershell
node --test backend/test/network.test.cjs frontend/test/network*.test.cjs
node backend/scripts/test-network-locations.cjs db.sql
```
