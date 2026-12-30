# Workstation inventory → PC migration

The data migration reads current `systems`, `system_specs`, `assets`, `asset_units`, `asset_categories` and active assignments. It does not import or execute `db.sql`. The root export can be used for a read-only preview.

## Check database connectivity

If a remote database connection returns `ETIMEDOUT`, the migration has not reached the database. Test just the connection first (no data or schema changes):

```powershell
npm run migrate:workstations-to-pcs -- --check-connection
```

The command uses the same `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, and `DB_NAME` as the backend. It prints the host and port without revealing credentials. Transient connection failures are retried up to three times (with bounded exponential backoff). `DB_CONNECT_ATTEMPTS` optionally allows one to six attempts and `DB_CONNECT_TIMEOUT_MS` adjusts the initial timeout. These controls only cover the handshake and a read-only `SELECT 1`; they never replay migration writes, transactions, or commits, and do not resolve a blocked network path. Authentication failures are not retried.

If a Windows TCP probe (`Test-NetConnection -ComputerName YOUR_DB_HOST -Port 3306`) fails, check authorized VPN/remote MySQL access or run the migration on the backend host that already reaches the database. Do not bypass database authorization or expose MySQL to all public IPs. The production backend image includes the scripts after the updated code is built and deployed. On that host, run a connection check and live dry-run before applying:

```sh
docker exec asset-management-backend npm run migrate:workstations-to-pcs -- --check-connection
docker exec asset-management-backend npm run migrate:workstations-to-pcs -- --dry-run
```

Backup the target database and pause concurrent writes before applying. If the application container must be stopped to pause writes, run the migration with a one-off container using the same deployed Compose configuration, environment and network instead of `docker exec`.

## Preview and apply

From `backend`:

```powershell
npm run migrate:workstations-to-pcs -- --dump
```

The export dated 30 December 2026 contains 16 workstations and 99 units. Its preview proposes **8 PC records, 8 complete PC inventory units, 27 part units in 23 items, 3 missing hardware categories, and no conflicts**. All eight existing laptop workstation links are explicitly verified against their physical inventory units, barcodes and assignment counts; no laptop assets, PC wrappers, or laptop components are created. These are preview counts, not a promise about a subsequently changed database.

Before a live migration, make a verified backup, stop application writes, and ensure schema migrations have already been run:

```powershell
npm run migrate:pcs
npm run migrate:barcodes
npm run migrate:workstations-to-pcs -- --dry-run
```

Review the live plan and resolve any reported conflicts. Supply your own active administrator account email (or user ID) to attribute the assignments and inventory history:

```powershell
npm run migrate:workstations-to-pcs -- --apply --actor="bhav.lamba@rocklime.com"
```

The apply command recalculates the live plan inside one InnoDB transaction, uses an advisory lock, verifies links/counts/barcodes, and rolls back on errors. Do not run with simultaneous inventory modifications. The data migration does not run schema DDL inside that transaction.

Run the read-only preview again after a successful commit: migrated PC links and existing laptop links should be reported as verified, without creating additional records. The PC must appear under **PCs**, its complete-unit asset and components under **Items/Inventory**, and the same original workstation under **Workstations**, still held by the same employee (or unassigned as before). Laptops appear under **Workstations → Laptop** and retain their existing **Items/Inventory** entries. They are not built PCs.

## Mapping and safeguards

- Original workstation ID, tag, employee, organisation, references, accessories, notes, specifications, software/license links and attachments remain unchanged. The PC is another `systems` row with no direct employee assignment; `pc_unit_id` points to its inventory unit, and that unit is assigned to the original desk. This keeps PC custody inherited through the workstation rather than duplicating it.
- The PC takes the workstation's tag as its name, such as `SPRP-PC01`, and `SPRP-PC01-CPU` as its tag.
- A laptop workstation uses the original laptop inventory unit as its sole computer. Verify the category, organisation, status, unique active assignment, unit/parent consistency, and hardware identifiers. Existing valid laptop links incur no writes. A missing link may be restored only when the workstation's serial/device ID uniquely identifies an available laptop unit; a missing unit or an occupied/mismatched/ambiguous link blocks execution for manual review. Missing unit identifiers may be filled from the matching legacy workstation, never replacing existing identifiers. No duplicate laptop record or speculative laptop hardware part is created. A workstation cannot contain both a PC and a laptop or multiple complete computers.
- Each documented detachable component becomes an assigned unit inside the PC. The same part in the same company is one item with several units, like the rest of the inventory. Item names are cleaned (`Intel(R) Core(TM) i5-9400F CPU @ 2.90GHz` becomes `Intel Core i5-9400F`); the recorded text stays on the specification sheet and in the unit's notes. Records that look mistyped are listed as REVIEW. An already assigned physical component is transferred with its original assignment closed as history; its barcode, metadata and stock quantity are not duplicated. An existing complete desktop can be reused if its identity and custody are unambiguous. Existing laptops and unrelated available PC stock are not consumed.
- The allocator generates numeric barcodes; the migration uses deterministic IDs and stable tags to detect retries. If an already-created PC was moved to another desk, a second PC is not created for its old one. Ambiguous matches, occupied units, or conflicting identifiers block execution rather than overwriting records.
- Existing CPU, RAM, storage, GPU, motherboard, power supply and OS descriptions are copied verbatim to the PC's specification sheet. Integrated graphics are not counted as an extra card; Apple M-series integrated hardware is retained in the PC specifications rather than represented as removable parts. No missing cabinet, motherboard, PSU, or drive design is invented.
- RAM and storage are inventoried as **one recorded capacity group each** where an individual component count is unavailable; physically inspect these before splitting them into separate sticks or disks. New entries have no invented price, serial, purchase date, image or location. `GOOD` is the schema's default condition, not a physical inspection. New PC records are dated when entered in the application, not when the hardware was originally built.
- Software remains associated with its original workstation to preserve current software/employee reports. The script does not duplicate licenses or infer that an installation has migrated to another computer.

Tests: `node --test test/workstation-pc-migration.test.cjs`. The offline test uses the export when present and verifies unique planned records, identity reuse, conflicts, integrated hardware and retries. Rehearsed on a restored copy of the 30 December export (MariaDB 10.11): only new rows were added, no existing row changed, a second run changed nothing, and a forced failure rolled everything back. The live server is MySQL 5.7, so still rehearse once on a copy there.
