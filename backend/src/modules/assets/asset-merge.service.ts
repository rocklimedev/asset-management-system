import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { Op, QueryTypes, Transaction } from 'sequelize';
import { randomUUID } from 'node:crypto';
import { AuthUser } from '@/common/decorator/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import { Asset, AssetStatus, AssetTrackingMode } from './models/asset.model';
import { AssetUnit, AssetUnitStatus } from './models/asset-unit.model';
import { AssetAssignment, AssignmentStatus } from './models/asset-assignment.model';
import { AssetHistory } from './models/asset-history.model';
import { AssetTransfer } from './models/asset-transfer.model';
import { InventoryHistory, InventoryChangeType } from './models/inventory-history.model';
import { System } from './models/system.model';
import { Employee } from '../organisation/models/employees.model';
import { SoftwareDetails, SoftwareUsage } from './models/software-details.model';
import { SoftwareLicense } from './models/software-license.model';
import { SoftwareLicenseAssignment, SoftwareAssignmentStatus } from './models/software-license-assignment.model';
import { SoftwareAssignment, SoftwareAssignmentStatus as LegacyStatus } from './models/software-assignment.model';
import type { RecordAttachment } from './record-attachments.service';

type Custody = { assetId: string; employeeId?: string | null; systemId?: string | null };
type Holder = { id: string; employeeId?: string | null; systemTag?: string };
type AssetIdentity = Pick<Asset, 'id' | 'name' | 'assetTag' | 'imageUrl' | 'imageKey' | 'attachments'>;

/** Resolve indirect custody using the workstation's current employee, not a stale assignment snapshot. */
export function custodyConflicts(
  targetId: string,
  sourceId: string,
  assignments: Custody[],
  workstations: Holder[],
  employeeNames = new Map<string, string>(),
): string[] {
  const systems = new Map(workstations.map(system => [system.id, system]));
  const keys = (assetId: string) => {
    const employeeIds = new Set<string>();
    const systemIds = new Set<string>();
    for (const a of assignments.filter(row => row.assetId === assetId)) {
      if (a.systemId) {
        systemIds.add(a.systemId);
        const employee = systems.get(a.systemId)?.employeeId;
        if (employee) employeeIds.add(employee);
      } else if (a.employeeId) {
        employeeIds.add(a.employeeId);
      }
    }
    return { employeeIds, systemIds };
  };
  const target = keys(targetId);
  const source = keys(sourceId);
  const conflicts: string[] = [];
  for (const id of target.employeeIds) {
    if (source.employeeIds.has(id)) conflicts.push(`Both assets are assigned to employee ${employeeNames.get(id) ?? id} (directly or through a workstation). Return or transfer one assignment before merging.`);
  }
  for (const id of target.systemIds) {
    if (source.systemIds.has(id) && !systems.get(id)?.employeeId) {
      conflicts.push(`Both assets are assigned to workstation ${systems.get(id)?.systemTag ?? id}. Return or transfer one assignment before merging.`);
    }
  }
  return conflicts;
}

/** Preserve both galleries, including pre-attachments legacy cover images.
 * No CDN object is copied or deleted. Identical files only need one reference.
 */
export function mergedAttachments(target: AssetIdentity, source: AssetIdentity): RecordAttachment[] {
  const files: RecordAttachment[] = [];
  const add = (file: RecordAttachment) => {
    if (files.some(other => other.purpose === file.purpose && ((file.key && other.key === file.key) || other.url === file.url))) return;
    files.push(files.some(other => other.id === file.id) ? { ...file, id: randomUUID() } : file);
  };
  for (const asset of [target, source]) {
    for (const file of asset.attachments ?? []) add(file);
    if (asset.imageUrl && !files.some(file => file.purpose === 'image' && (file.url === asset.imageUrl || (asset.imageKey && file.key === asset.imageKey)))) {
      add({
        id: randomUUID(), key: asset.imageKey ?? '', url: asset.imageUrl,
        name: `${asset.name} - cover image`.slice(0, 255),
        mimeType: 'image/*', size: 0, purpose: 'image',
      });
    }
  }
  return files;
}

export function mergedQuantities(target: Pick<Asset, 'quantity' | 'status'>, source: Pick<Asset, 'quantity' | 'status'>, units: Pick<AssetUnit, 'id' | 'status'>[], legacyActiveCount = 0) {
  const quantityAssigned = units.filter(unit => unit.status === AssetUnitStatus.ASSIGNED).length + legacyActiveCount;
  const quantity = Math.max(Number(target.quantity ?? 0) + Number(source.quantity ?? 0), units.length, quantityAssigned);
  const available = units.some(unit => unit.status === AssetUnitStatus.AVAILABLE);
  const statuses = new Set(units.map(unit => unit.status));
  let status = AssetStatus.AVAILABLE;
  if (quantityAssigned) status = AssetStatus.ASSIGNED;
  else if (available || !units.length) {
    if (target.status === AssetStatus.IDLE && source.status === AssetStatus.IDLE) status = AssetStatus.IDLE;
    else if (!units.length && target.status === source.status) status = target.status;
  } else if (statuses.has(AssetUnitStatus.REPAIR)) status = AssetStatus.REPAIR;
  else if (statuses.has(AssetUnitStatus.DAMAGED)) status = AssetStatus.DAMAGED;
  else if (statuses.has(AssetUnitStatus.LOST)) status = AssetStatus.LOST;
  else if (statuses.has(AssetUnitStatus.RETIRED)) status = AssetStatus.RETIRED;
  else if (statuses.has(AssetUnitStatus.DISPOSED)) status = AssetStatus.DISPOSED;
  return { quantity, quantityAssigned, status };
}

@Injectable()
export class AssetMergeService {
  constructor(@InjectConnection() private readonly db: Sequelize, private readonly audit: AuditService) {}

  /** Preview and commit share the exact same checks. Commit always rechecks inside its transaction. */
  private async inspect(targetId: string, sourceId: string, transaction: Transaction) {
    if (targetId === sourceId) throw new BadRequestException('Choose two different assets.');
    const lock = transaction.LOCK.UPDATE;
    // Lock parent records in a consistent order to serialize simultaneous merges.
    const assets = await Asset.findAll({ where: { id: { [Op.in]: [targetId, sourceId] } }, order: [['id', 'ASC']], transaction, lock });
    const target = assets.find(asset => asset.id === targetId);
    const source = assets.find(asset => asset.id === sourceId);
    if (!target || !source) throw new NotFoundException('One of the selected assets no longer exists.');
    if (target.categoryId !== source.categoryId || target.kind !== source.kind) throw new BadRequestException('Assets must belong to the same category.');

    const assetIds = [target.id, source.id];
    const units = await AssetUnit.findAll({ where: { assetId: { [Op.in]: assetIds } }, transaction, lock });
    const assignments = await AssetAssignment.findAll({ where: { assetId: { [Op.in]: assetIds }, status: AssignmentStatus.ACTIVE }, transaction, lock });
    const holders: Custody[] = assignments.map(a => ({ assetId: a.assetId, employeeId: a.employeeId, systemId: a.systemId }));
    const software = target.kind === 'SOFTWARE';
    let details: SoftwareDetails[] = [];
    let parentId: string | null = null;
    const conflicts: string[] = [];

    if (software) {
      // Software also has two installation tables, neither of which is an equipment assignment.
      const modern = await SoftwareLicenseAssignment.findAll({ where: { assetId: { [Op.in]: assetIds }, assignmentStatus: SoftwareAssignmentStatus.ACTIVE }, transaction, lock });
      const legacy = await SoftwareAssignment.findAll({ where: { softwareAssetId: { [Op.in]: assetIds }, status: LegacyStatus.ACTIVE }, transaction, lock });
      holders.push(...modern.map(a => ({ assetId: a.assetId, systemId: a.systemId })), ...legacy.map(a => ({ assetId: a.softwareAssetId, systemId: a.systemId })));
      details = await SoftwareDetails.findAll({ where: { assetId: { [Op.in]: assetIds } }, transaction, lock });
      const keep = details.find(d => d.assetId === targetId);
      const discard = details.find(d => d.assetId === sourceId);
      const kp = keep?.parentSoftwareId ?? null;
      const sp = discard?.parentSoftwareId ?? null;
      if (kp && sp && kp !== sp && kp !== sourceId && sp !== targetId) conflicts.push('These software records belong to different parent suites. Resolve their licence hierarchy before merging.');
      parentId = kp === sourceId ? sp : sp === targetId ? kp : kp ?? sp;
      if (parentId === targetId || parentId === sourceId) parentId = null;
      // Following remaining ancestors must not reach either record.
      const seen = new Set(assetIds);
      let cursor = parentId;
      while (cursor) {
        if (seen.has(cursor)) {
          conflicts.push('Merging would create a circular software hierarchy. Resolve the parent suite first.');
          break;
        }
        seen.add(cursor);
        const parent = await SoftwareDetails.findOne({ where: { assetId: cursor }, transaction, lock });
        cursor = parent?.parentSoftwareId ?? null;
      }
    }

    const systemIds = [...new Set(holders.flatMap(a => a.systemId ? [a.systemId] : []))].sort();
    const workstations = systemIds.length ? await System.findAll({ where: { id: { [Op.in]: systemIds } }, order: [['id', 'ASC']], transaction, lock }) : [];
    const employeeIds = [...new Set([...holders.flatMap(a => !a.systemId && a.employeeId ? [a.employeeId] : []), ...workstations.flatMap(s => s.employeeId ? [s.employeeId] : [])])];
    const employees = employeeIds.length ? await Employee.findAll({ where: { id: { [Op.in]: employeeIds } }, attributes: ['id', 'name'], transaction, paranoid: false }) : [];
    conflicts.push(...custodyConflicts(targetId, sourceId, holders, workstations, new Map(employees.map(e => [e.id, e.name]))));

    // An assigned unit with no known holder cannot be checked for the requested conflict.
    const unitById = new Map(units.map(unit => [unit.id, unit]));
    const assignedUnitIds = new Set(assignments.map(a => a.assetUnitId).filter(Boolean));
    if (units.some(u => u.status === AssetUnitStatus.ASSIGNED && !assignedUnitIds.has(u.id))) conflicts.push('An assigned unit has no active custody record. Correct its assignment before merging.');
    if (assignments.some(a => a.assetUnitId && unitById.get(a.assetUnitId)?.assetId !== a.assetId)) conflicts.push('An active assignment points to a unit belonging to a different asset. Correct its assignment before merging.');
    if (assignments.some(a => a.assetUnitId && unitById.has(a.assetUnitId) && unitById.get(a.assetUnitId)?.status !== AssetUnitStatus.ASSIGNED)) conflicts.push('A unit has an active assignment but is not marked assigned. Correct its status before merging.');
    if (assignments.filter(a => a.assetUnitId).length !== assignedUnitIds.size) conflicts.push('A physical unit has multiple active assignments. Resolve its custody before merging.');
    if (holders.some(a => a.systemId && !workstations.some(s => s.id === a.systemId))) conflicts.push('An assignment points to a missing workstation. Correct its assignment before merging.');
    if (assignments.some(a => !a.systemId && !a.employeeId)) conflicts.push('An active assignment has no employee or workstation. Correct its assignment before merging.');

    const files = mergedAttachments(target, source);
    const counts = mergedQuantities(target, source, units, assignments.filter(a => !a.assetUnitId).length);
    // Receiving records are not a Sequelize model, but are real FKs with ON DELETE CASCADE.
    const receipts = await this.db.query<{ assetId: string }>('SELECT asset_id AS assetId FROM asset_receipts WHERE asset_id IN (:ids) FOR UPDATE', { replacements: { ids: assetIds }, type: QueryTypes.SELECT, transaction });
    const summary = (asset: Asset) => ({
      id: asset.id, name: asset.name, assetTag: asset.assetTag ?? null,
      quantity: Number(asset.quantity ?? 0),
      units: units.filter(u => u.assetId === asset.id).length,
      assigned: holders.filter(a => a.assetId === asset.id).length,
      attachments: mergedAttachments(asset, asset).length,
      receipts: receipts.filter(r => r.assetId === asset.id).length,
    });
    const preview = {
      target: summary(target), source: summary(source), conflicts, canMerge: conflicts.length === 0,
      result: { ...counts, units: units.length, attachments: files.length, receipts: receipts.length },
    };
    return { target, source, units, files, counts, software, details, parentId, preview };
  }

  async preview(targetId: string, sourceId: string) {
    return this.db.transaction(async transaction => (await this.inspect(targetId, sourceId, transaction)).preview);
  }

  async merge(targetId: string, sourceId: string, actor: AuthUser) {
    return this.db.transaction(async transaction => {
      const plan = await this.inspect(targetId, sourceId, transaction);
      if (!plan.preview.canMerge) throw new ConflictException(plan.preview.conflicts.join(' '));
      const { target, source, counts, files, units, software, details, parentId } = plan;
      const sourceSoftwareDetails = details.find(d => d.assetId === source.id)?.toJSON();
      const options = { where: { assetId: source.id }, transaction };
      // Keep unit primary keys, codes, serials, photos (including raw JSON columns), locations,
      // credentials, request references and all assignment primary keys unchanged.
      await AssetUnit.update({ assetId: target.id }, options);
      await AssetAssignment.update({ assetId: target.id }, options);
      await AssetHistory.update({ assetId: target.id }, options);
      await InventoryHistory.update({ assetId: target.id }, options);
      await AssetTransfer.update({ assetId: target.id }, options);
      await this.db.query('UPDATE asset_receipts SET asset_id=:target WHERE asset_id=:source', { replacements: { target: target.id, source: source.id }, transaction });

      if (software) {
        await SoftwareLicense.update({ assetId: target.id }, options);
        await SoftwareLicenseAssignment.update({ assetId: target.id }, options);
        await SoftwareAssignment.update({ softwareAssetId: target.id }, { where: { softwareAssetId: source.id }, transaction });
        const keep = details.find(d => d.assetId === target.id);
        const discard = details.find(d => d.assetId === source.id);
        if (keep) {
          if (discard) await discard.destroy({ transaction });
          await keep.update({ parentSoftwareId: parentId, ...(plan.preview.target.assigned + plan.preview.source.assigned > 0 && keep.usage !== SoftwareUsage.BLOCKED ? { usage: SoftwareUsage.IN_USE } : {}) }, { transaction });
        } else if (discard) {
          await discard.update({ assetId: target.id, parentSoftwareId: parentId }, { transaction });
        }
        await SoftwareDetails.update({ parentSoftwareId: target.id }, { where: { parentSoftwareId: source.id, assetId: { [Op.ne]: target.id } }, transaction });
      }

      const cover = files.find(f => f.purpose === 'image');
      // The survivor's descriptive fields stay authoritative; original source metadata remains
      // available via the merge audit event. No storage file is deleted on merge.
      await target.update({
        ...counts, attachments: files,
        trackingMode: target.trackingMode === AssetTrackingMode.INDIVIDUAL || source.trackingMode === AssetTrackingMode.INDIVIDUAL ? AssetTrackingMode.INDIVIDUAL : target.trackingMode,
        imageKey: target.imageUrl ? target.imageKey ?? null : source.imageUrl ? source.imageKey ?? null : cover?.key || null,
        imageUrl: target.imageUrl || source.imageUrl || cover?.url || null,
      }, { transaction });

      const note = `Merged ${source.name}${source.assetTag ? ` (${source.assetTag})` : ''} into ${target.name}. ${plan.preview.source.units} units, ${plan.preview.source.attachments} attachments and ${plan.preview.source.receipts} receiving records retained.`;
      await AssetHistory.create({ assetId: target.id, action: 'ASSET_MERGED', performedBy: actor.name, fromValue: source.name, toValue: target.name, notes: note } as AssetHistory, { transaction });
      await InventoryHistory.create({ assetId: target.id, changeType: InventoryChangeType.ADJUSTMENT, quantityDelta: 0, quantityAfter: counts.quantity, quantityAssignedAfter: counts.quantityAssigned, performedBy: actor.name, reason: note + ' No new stock was received.' } as InventoryHistory, { transaction });
      await this.audit.log({
        userId: actor.id, action: 'ASSET_MERGED', entity: 'Asset', entityId: target.id,
        metadata: {
          sourceId: source.id, targetId: target.id, sourceName: source.name, sourceTag: source.assetTag ?? null,
          sourceMetadata: {
            kind: source.kind, categoryId: source.categoryId, organisationId: source.organisationId, manufacturer: source.manufacturer,
            model: source.model, serialNumber: source.serialNumber, purchaseDate: source.purchaseDate, purchasePrice: source.purchasePrice,
            vendorId: source.vendorId, invoiceNumber: source.invoiceNumber, warrantyStart: source.warrantyStart, warrantyExpiry: source.warrantyExpiry,
            locationId: source.locationId, condition: source.condition, notes: source.notes, reorderLevel: source.reorderLevel,
            trackingMode: source.trackingMode, status: source.status, quantity: source.quantity, quantityAssigned: source.quantityAssigned,
            imageKey: source.imageKey, imageUrl: source.imageUrl,
          },
          sourceSoftwareDetails,
          movedUnitIds: units.filter(u => u.assetId === source.id).map(u => u.id),
          result: plan.preview.result,
        },
      }, transaction);
      // Do not use the normal delete service: it deletes units/history and the source image.
      await source.destroy({ transaction });
      return { id: target.id, kind: target.kind, message: 'Assets merged successfully.', ...plan.preview.result };
    });
  }
}
